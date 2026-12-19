import { escapeHtml } from "@services/escape";
import el from "@elements";
import { Category, Segment, Stat, User, World, WorldEntity } from "@entities";
import FileService from "@services/fileService";
import Helpers from "@services/helpers";
import { delData, getData, postData, putData } from "@services/request";
import commentSection from "@views/commentSection/commentSection.ctrl";

const html = Helpers.html;

export default async function worldEntityCtrl(entity: WorldEntity, category: Category, world: World) {
    el.title.textContent = `Many Worlds: ${world.name} -- ${entity.name} (${Helpers.singularize(category.name)})`;
    commentSection('worldEntity', entity.id);

    const segmentDiv = el.divs.id('entity-segments')!;

    const applyEntityUpdate = (res: WorldEntity) => {
        entity = res;
        entity.segments = (entity.segments ?? []).filter(segment => segment.isActive !== false);
        entity.stats = (entity.stats ?? []).filter(stat => stat.isActive !== false);
    };

    const getSegmentById = (segmentId: number, fallback: Segment): Segment =>
        entity.segments.find(s => s.id === segmentId) ?? fallback;

    const syncSegment = (updated: Segment) => {
        const idx = entity.segments.findIndex(s => s.id === updated.id);
        if (idx !== -1) entity.segments[idx] = updated;
        else entity.segments.push(updated);
    };

    const getStatById = (statId: number, fallback: Stat): Stat =>
        entity.stats.find(s => s.id === statId) ?? fallback;

    const syncStat = (updated: Stat) => {
        const idx = entity.stats.findIndex(s => s.id === updated.id);
        if (idx !== -1) entity.stats[idx] = updated;
        else entity.stats.push(updated);
    };

    const removeStatFromEntity = (statId: number) => {
        entity.stats = entity.stats.filter(s => s.id !== statId);
    };

    const sortSegments = (segments: Segment[]) => {
        segments.sort((a, b) => a.displayOrder - b.displayOrder);
        segments.forEach((segment, index) => {
            segment.displayOrder = index + 1;
        });
    };

    const createSaveSegmentBtn = (segmentDescription: HTMLElement, segmentId: number, fallbackSegment: Segment, editBtn: HTMLButtonElement) => {
        const saveBtn = html`<button class="save-segment-btn">Save Segment</button>`;
        saveBtn.addEventListener('click', () => {
            const currentSegment = getSegmentById(segmentId, fallbackSegment);
            const newDescription = segmentDescription.innerHTML.doubleBreakDivs().stripScripts().trim();
            if (newDescription && newDescription !== currentSegment.description) {
                currentSegment.description = newDescription;
                syncSegment(currentSegment);
                putData<Segment>('/edit-segment', currentSegment).then((res) => {
                    syncSegment(res);
                }).catch(error => {
                    alert('Error updating segment: ' + error);
                });
            }
            segmentDescription.innerHTML = currentSegment.description
                ? currentSegment.description
                : 'No description available for this segment.';
            segmentDescription.contentEditable = 'false';
            saveBtn.remove();
            editBtn.style.display = 'inline-block';
        }, { signal: el.signal });
        document.addEventListener('keydown', function handler(e) {
            if (e.key === 'Escape') {
                const currentSegment = getSegmentById(segmentId, fallbackSegment);
                segmentDescription.innerHTML = currentSegment.description
                    ? currentSegment.description
                    : 'No description available for this segment.';
                segmentDescription.contentEditable = 'false';
                saveBtn.remove();
                editBtn.style.display = 'inline-block';
                document.removeEventListener('keydown', handler);
            }
            if (e.key === 'Enter' && e.shiftKey) {
                e.preventDefault();
                saveBtn.click();
                editBtn.style.display = 'inline-block';
                document.removeEventListener('keydown', handler);
            }
        }, { signal: el.signal });
        editBtn.parentElement!.insertBefore(saveBtn, editBtn.nextSibling);
    };

    const editSegment = (segmentId: number, fallbackSegment: Segment) => (event: Event) => {
        const currentSegment = getSegmentById(segmentId, fallbackSegment);
        const segmentDescription = (event.target as HTMLElement).parentElement!.querySelector('p');
        segmentDescription!.contentEditable = 'true';
        segmentDescription!.innerHTML = currentSegment.description
            ? currentSegment.description
            : 'No description available for this segment.';
        segmentDescription!.focus();
        (event.target as HTMLButtonElement).style.display = 'none';

        createSaveSegmentBtn(segmentDescription!, segmentId, currentSegment, event.target as HTMLButtonElement);
    };

    const deleteSegment = (segmentId: number, fallbackSegment: Segment) => (event: Event) => {
        const currentSegment = getSegmentById(segmentId, fallbackSegment);
        if (confirm(`Are you sure you want to delete the segment "${currentSegment.name}"? This action cannot be undone.`)) {
            delData<void>('/delete-segment', currentSegment).then(() => {
                entity.segments = entity.segments.filter(s => s.id !== currentSegment.id);
                (event.target as HTMLButtonElement).parentElement!.remove();
            }).catch(error => {
                alert('Error deleting segment: ' + error);
            });
        }
    };

    const createSegmentElement = (segment: Segment) => {
        const editDeleteSegment = `
            <button class="edit-segment-btn">Edit Segment</button>
            <button class="delete-segment-btn">Delete Segment</button>
        `;
        const gripLines = `
            <i class="fa fa-grip-lines"></i>
        `
        const segmentContent = html`
            <div class="entity-segment" data-draggable="true" data-id="${segment.id}">
                <div class="header">
                    <h3>${escapeHtml(segment.name)}</h3>
                    ${el.checkAdmin(gripLines, true)}
                </div>
                <p>${segment.description}</p>
                ${el.checkAdmin(editDeleteSegment, true)}
            </div>
        `;

        const editSegmentBtn = segmentContent.querySelector('.edit-segment-btn') as HTMLButtonElement | undefined;
        if (editSegmentBtn) editSegmentBtn.addEventListener('click', editSegment(segment.id, segment), { signal: el.signal });
        const deleteSegmentBtn = segmentContent.querySelector('.delete-segment-btn') as HTMLButtonElement | undefined;
        if (deleteSegmentBtn) deleteSegmentBtn.addEventListener('click', deleteSegment(segment.id, segment), { signal: el.signal });

        const btn = segmentDiv.querySelector('#add-segment-btn');
        if (btn) {
            btn.insertAdjacentElement('beforebegin', segmentContent)
        } else {
            segmentDiv.appendChild(segmentContent);
        }
    };

    const entityStatsDiv = el.divs.id('entity-stats')!;
    const statsList = entityStatsDiv.querySelector('ul')!;

    // --- Organization / Helper Functions ---

    const renderStats = () => {
        entityStatsDiv.appendChild(statsList);
        if (entity.stats.length > 0) {
            statsList.innerHTML = ''
            entity.stats.forEach(stat => {
                const statItem = buildStatItem(stat, getStatById, syncStat, removeStatFromEntity);
                statsList.appendChild(statItem);
            });
        } else {
            const noStatsMsg = html`<li id="no-stats-msg">This Entity Has No Stats</li>`;
            statsList.appendChild(noStatsMsg);
        }
    };

    const renderSegments = () => {
        sortSegments(entity.segments);
        entity.segments.forEach(createSegmentElement);
    };

    const setupImageDisplay = () => {
        if (entity.entityImgUrl) {
            el.imgs.id('entity-thumbnail')!.title = 'Click to enlarge image';
            el.imgs.id('entity-thumbnail')!.style.cursor = 'pointer';
        }
    };

    const setupEditorControls = () => {
        if (el.checkAdmin<boolean>() || entity.editors.find(e => e.id === el.currentUser?.id)) {
            const editEntityDescriptionBtn = html`<i class="fas fa-pencil edit-entity-description" title="Edit Description"></i>`;
            editEntityDescriptionBtn.addEventListener('click', () => {
                editEntityDescriptionBtn.style.display = 'none';
                const descriptionP = el.divs.id('entity-description')!.querySelector('p')!;
                descriptionP.contentEditable = 'true';
                descriptionP.innerHTML = entity.description
                    ? entity.description
                    : 'No description available for this entity.';
                descriptionP.focus();
                const saveBtn = html`<button id="save-entity-description-btn">Save Description</button>`;
                saveBtn.addEventListener('click', () => {
                    const newDescription = descriptionP.innerHTML.doubleBreakDivs().stripScripts().trim();
                    if (newDescription && newDescription !== entity.description) {
                        entity.description = newDescription;
                        putData<WorldEntity>('/edit-entity', entity).then((res) => {
                            applyEntityUpdate(res);
                        }).catch(error => {
                            alert('Error updating entity description: ' + error);
                        });
                    }
                    descriptionP.innerHTML = entity.description || 'No description available for this entity.';
                    descriptionP.contentEditable = 'false';
                    saveBtn.remove();
                    editEntityDescriptionBtn.style.display = 'inline-block';
                }, { signal: el.signal });
                document.addEventListener('keydown', function handler(e) {
                    if (e.key === 'Escape') {
                        descriptionP.innerHTML = entity.description;
                        descriptionP.contentEditable = 'false';
                        saveBtn.remove();
                        editEntityDescriptionBtn.style.display = 'inline-block';
                        document.removeEventListener('keydown', handler);
                    }
                    if (e.key === 'Enter' && e.shiftKey) {
                        e.preventDefault();
                        saveBtn.click();
                        editEntityDescriptionBtn.style.display = 'inline-block';
                        document.removeEventListener('keydown', handler);
                    }
                }, { signal: el.signal });
                descriptionP.parentElement!.appendChild(saveBtn);
            }, { signal: el.signal });
            el.divs.id('entity-description')!.appendChild(editEntityDescriptionBtn);

            const editShortDescBtn = html`<button id="edit-short-description-btn" title="The short description is for display on the list of entities on the World and Category pages, and will not show on the Entity page.">Edit Short Description</button>`;
            editShortDescBtn.addEventListener('click', () => {
                const newShortDesc = prompt('Enter new short description:', entity.shortDescription) || entity.shortDescription;
                if (newShortDesc && newShortDesc !== entity.shortDescription) {
                    entity.shortDescription = newShortDesc.stripScripts();
                    putData<WorldEntity>('/edit-entity', entity).then((res) => {
                        applyEntityUpdate(res);
                    }).catch(error => {
                        alert('Error updating short description: ' + error);
                    });
                }
            }, { signal: el.signal });
            el.divs.id('entity-description')!.insertAdjacentElement('afterend', editShortDescBtn);

            const addSegmentBtn = html`<button id="add-segment-btn">Add Segment</button>`;
            addSegmentBtn.addEventListener('click', () => {
                const segmentName = prompt('Enter segment name:')?.trim();
                if (segmentName) {
                    const existingIds = new Set(entity.segments.map(s => s.id).filter(Boolean));
                    const nextOrder = entity.segments.reduce((max, s) => Math.max(max, s.displayOrder ?? 0), 0) + 1;
                    const newSegment = new Segment(segmentName.stripScripts(), '', nextOrder);
                    entity.segments.push(newSegment);
                    putData<WorldEntity>('/edit-entity', entity).then((res) => {
                        applyEntityUpdate(res);
                        const savedSegment = entity.segments.find(s => s.id && !existingIds.has(s.id))
                            ?? entity.segments[entity.segments.length - 1];
                        if (savedSegment) {
                            createSegmentElement(savedSegment);
                        }
                    }).catch(error => {
                        entity.segments = entity.segments.filter(s => s !== newSegment);
                        alert('Error adding new segment: ' + error);
                        console.error(error);
                    });
                }
            }, { signal: el.signal });
            segmentDiv.appendChild(addSegmentBtn);

            const addStatBtn = html`<button id="add-stat-btn">Add Stat</button>`;
            addStatBtn.addEventListener('click', () => {
                const statName = prompt('Enter stat name:')?.trim().stripScripts();
                const statValue = prompt('Enter stat value:')?.trim().stripScripts();
                if (statName && statValue) {
                    postData<Stat>('/add-stat', new Stat(statName, statValue, true, entity)).then(response => {
                        const noStatsMessage = statsList.querySelector('#no-stats-msg');
                        if (noStatsMessage) noStatsMessage.remove();
                        syncStat(response);
                        const statItem = buildStatItem(response, getStatById, syncStat, removeStatFromEntity);
                        statsList.appendChild(statItem);
                    }).catch(error => {
                        alert('Error creating stat: ' + error);
                    });
                } else {
                    alert('Stat name and value are required to add a new stat.');
                }
            }, { signal: el.signal });
            entityStatsDiv.appendChild(addStatBtn);

            const entityThumbnail = el.imgs.id('entity-thumbnail')!;
            entityThumbnail.style.cursor = 'pointer';
            if (!entity.entityImgUrl) {
                entityThumbnail.title = 'Click to change entity image';
                entityThumbnail.addEventListener('click', () => uploadImage(entity, entityThumbnail, applyEntityUpdate), { signal: el.signal });
            }

            const removeImageBtn = html`<button id="remove-entity-image-btn">Remove Image</button>`;
            removeImageBtn.addEventListener('click', () => {
                if (!entity.entityImgUrl) {
                    alert('No entity image to remove.');
                    return;
                }
                if (confirm('Are you sure you want to remove the entity image?')) {
                    entity.entityImgUrl = '';
                    putData<WorldEntity>('/edit-entity', entity).then((res) => {
                        applyEntityUpdate(res);
                        entityThumbnail.src = '/storage/images/default-thumbnail.jpg';
                        entityThumbnail.style.cursor = 'pointer';
                        entityThumbnail.title = 'Click to change entity image';
                        entityThumbnail.addEventListener('click', () => uploadImage(entity, entityThumbnail, applyEntityUpdate), { signal: el.signal });
                    }).catch(error => {
                        alert('Error removing entity image: ' + error);
                    });
                }
            }, { signal: el.signal });
            entityThumbnail.insertAdjacentElement('afterend', removeImageBtn);

            el.checkAdmin(() => {
                // add multiple selection for editors
                let allUsers: User[] = [];
                const editEditors = html`<select multiple id="edit-entity-editors"></select>` as HTMLSelectElement;
                getData<User[]>('/get-all-users').then(allUsersRes => {
                    allUsers = allUsersRes;
                    allUsers.forEach(user => {
                        const option = html`<option value="${user.id}">${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)} (${escapeHtml(user.username)})</option>` as HTMLOptionElement;
                        if (entity.editors.find(e => e.id === user.id)) {
                            option.selected = true;
                        }
                        editEditors.appendChild(option);
                    });
                }).catch(error => {
                    alert('Error fetching users for editors list: ' + error);
                });
                editEditors.addEventListener('change', () => {
                    const selectedOptions = Array.from(editEditors.selectedOptions).map(option => Number(option.value));
                    const selectedUsers = selectedOptions.map(id => {
                        return allUsers.find(user => user.id === id);
                    }).filter(user => user !== undefined) as User[];
                    entity.editors = selectedUsers;
                    putData<WorldEntity>('/edit-entity', entity).then((res) => {
                        applyEntityUpdate(res);
                    }).catch(error => {
                        alert('Error updating entity editors: ' + error);
                    });
                }, { signal: el.signal });

                entityStatsDiv.appendChild(
                    html`<label for="edit-entity-editors" style="display:block;width:100%">Entity Editors:</label>`
                );

                entityStatsDiv.appendChild(editEditors);
            });

            // Re-order segments for admins/editors
            Helpers.enableDragReorder({
                container: segmentDiv,
                items: Array.from(segmentDiv.querySelectorAll('.entity-segment')),
                itemSelector: '.entity-segment[data-draggable="true"]',
                dragHandleSelector: '.fa-grip-lines',
                pinnedElement: segmentDiv.querySelector('#add-segment-btn') as HTMLElement | null,
                onReorder: async () => {
                    const segmentElements = segmentDiv.querySelectorAll('.entity-segment');
                    const updates: Segment[] = [];
                    Array.from(segmentElements).forEach((segmentEl, index) => {
                        const segmentId = Number(segmentEl.getAttribute('data-id'));
                        const segmentToSave = entity.segments.find(s => s.id === segmentId);
                        if (segmentToSave) {
                            segmentToSave.displayOrder = index + 1;
                            updates.push(segmentToSave);
                        }
                    });
                    try {
                        const savedSegments = await putData<Segment[]>('/edit-segments', updates);
                        savedSegments?.forEach(syncSegment);
                    } catch (error) {
                        alert('Error saving new segment order: ' + error);
                    }
                }
            });
        }
    };

    // --- Execution ---
    renderStats();
    renderSegments();
    setupImageDisplay();
    setupEditorControls();
}

const buildStatItem = (
    stat: Stat,
    getStatById: (id: number, fallback: Stat) => Stat,
    onStatUpdated: (updated: Stat) => void,
    onStatDeleted: (statId: number) => void
) => {
    const statId = stat.id;
    const editDeleteStat = `
        <span style="display:flex;gap:5px;">
            <span class="fa fa-pencil" title="Edit Stat" style="cursor: pointer;"></span>
            <span class="fa fa-times" title="Delete Stat" style="cursor: pointer;"></span>
        </span>
    `
    const statElement = html`
        <li>
            <span><b>${escapeHtml(stat.name)}:</b> ${escapeHtml(stat.value)}</span>
            ${el.checkAdmin(editDeleteStat, true)}
        </li>
    `;

    el.checkAdmin(() => {
        const editBtn = statElement.querySelector('.fa-pencil') as HTMLElement;
        editBtn.addEventListener('click', () => {
            const currentStat = getStatById(statId, stat);
            const newName = prompt('Enter new stat name:', currentStat.name)?.trim();
            const newValue = prompt('Enter new stat value:', currentStat.value)?.trim();
            if (newName && newValue && (newName !== currentStat.name || newValue !== currentStat.value)) {
                currentStat.name = newName.stripScripts();
                currentStat.value = newValue.stripScripts();
                onStatUpdated(currentStat);
                putData<Stat>('/edit-stat', currentStat).then((res) => {
                    onStatUpdated(res);
                    statElement.querySelector('span')!.innerHTML = `<b>${escapeHtml(res.name)}:</b> ${escapeHtml(res.value)}`;
                }).catch(error => {
                    alert('Error updating stat: ' + error);
                });
            }
        }, { signal: el.signal });

        const deleteBtn = statElement.querySelector('.fa-times') as HTMLElement;
        deleteBtn.addEventListener('click', () => {
            const currentStat = getStatById(statId, stat);
            if (confirm(`Are you sure you want to delete the stat "${currentStat.name}"? This action cannot be undone.`)) {
                delData<void>('/delete-stat', currentStat).then(() => {
                    onStatDeleted(currentStat.id);
                    statElement.parentElement!.querySelectorAll('li').length === 1 &&
                        statElement.parentElement!.appendChild(
                            html`<li id="no-stats-msg">This Entity Has No Stats</li>`
                        );
                    statElement.remove();
                }).catch(error => {
                    alert('Error deleting stat: ' + error);
                });
            }
        }, { signal: el.signal });
    });

    return statElement;
}

const uploadImage = (entity: WorldEntity, entityThumbnail: HTMLImageElement, onEntityUpdate: (res: WorldEntity) => void) => {
    const fileInput = html`<input type="file" accept="image/*" style="display: none;" />` as HTMLInputElement;
    el.body.appendChild(fileInput);
    fileInput.addEventListener('change', () => {
        const file = fileInput.files ? fileInput.files[0] : null;
        if (file) {
            FileService.uploadFile(file, 'images').then(filePath => {
                entity.entityImgUrl = filePath;
                putData<WorldEntity>('/edit-entity', entity).then((res) => {
                    onEntityUpdate(res);
                    entityThumbnail.src = res.entityImgUrl;
                    entityThumbnail.title = 'Click to enlarge image';
                }).catch(error => {
                    alert('Error updating entity with new image URL: ' + error);
                });
            }).catch(error => {
                alert('Error uploading image: ' + error);
            });
        } else {
            alert('No file selected.');
        }
        el.body.removeChild(fileInput);
    }, { signal: el.signal });
    fileInput.click();
};