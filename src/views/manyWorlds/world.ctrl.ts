import { escapeHtml } from "@services/escape";
import el from "@elements";
import { Category, World, WorldEntity } from "@entities";
import Helpers from "@services/helpers";
import { getData, postData, putData } from "@services/request";
import commentSection from "@views/commentSection/commentSection.ctrl";

const html = Helpers.html;

export default async function world(world: World) {
    el.title.textContent = `Many Worlds: ${world.name}`;
    commentSection('world', world.id);

    const categoriesContainer = el.divs.id('world-categories')!;

    // --- Organization / Helper Functions ---

    const setupAdminDescription = () => {
        el.checkAdmin(() => {
            const editDescriptionBtn = html`<i class="fas fa-pencil edit-world-description" title="Edit Description"></i>`;
            editDescriptionBtn.addEventListener('click', () => {
                const newDescription = prompt('Enter new world description:', world.description) || world.description;
                if (!!newDescription && newDescription !== world.description) {
                    world.description = newDescription.stripScripts();
                    putData<World>('/edit-world', world).then((res) => {
                        world = res;
                        const descriptionPara = el.divs.id('world-description')!.querySelector('p')!;
                        descriptionPara.textContent = world.description || 'No description available for this world.';
                    }).catch(error => {
                        alert('Error updating world description: ' + error.message);
                    });
                }
            }, { signal: el.signal });
            el.divs.id('world-description')!.appendChild(editDescriptionBtn);
        });
    };

    const renderCategories = async () => {
        const categories = await getData<Category[]>('/get-categories', { worldId: world.id });

        if (categories?.length > 0) {
            categoriesContainer.innerHTML = '';
            categories.forEach(category => {
                const categoryUrl = `/many-worlds/world/${world.id}/category/${escapeHtml(category.id)}`;
                const categoryName = escapeHtml(category.name);
                const categoryDiv = html`
                    <div class="category-container">
                        <a href="${categoryUrl}"><h2>${categoryName}</h2></a>
                        <small style="text-align: center;display: block;width: 100%;">
                            <i>random selection of ${category.worldEntities.length} entries in this category</i>
                        </small>
                        <ul class="entity-list"></ul>
                        <a class="view-all-category-btn" href="${categoryUrl}">View All ${categoryName}</a>
                    </div>
                `;
                const entityList = categoryDiv.querySelector('.entity-list')!;
                if (category.worldEntities.length === 0) {
                    const noEntitiesMsg = html`<p>No entities available in this category.</p>`;
                    categoryDiv.replaceChild(noEntitiesMsg, entityList);
                } else {
                    category.worldEntities.forEach(entity => {
                        const entityItem = html`<li><a href="${categoryUrl}/entity/${entity.id}">${escapeHtml(entity.name)}</a>: ${entity.shortDescription}</li>`;
                        entityList.appendChild(entityItem);
                    });
                }
                categoriesContainer.appendChild(categoryDiv);
            });
        }
    };

    const setupAdminCategories = () => {
        el.checkAdmin(() => {
            const addCategoryBtn = html`<button id="add-category-btn">Add Category</button>`;
            addCategoryBtn.addEventListener('click', () => {
                const categoryName = prompt('Enter new category name:')?.trim().stripScripts();
                if (categoryName) {
                    const newCategory = new Category(categoryName, '', [world]);
                    postData<Category>('/create-category', newCategory).then(response => {
                        const noCatsMsg = el.paragraphs.id('no-categories');
                        if (noCatsMsg) noCatsMsg.remove();
                        const categoryUrl = `/many-worlds/world/${world.id}/category/${escapeHtml(response.id)}`;
                        const categoryName = escapeHtml(response.name);
                        const categoryDiv = html`
                            <div class="category-container">
                                <a href="${categoryUrl}"><h2>${categoryName}</h2></a>
                                <p>No entities available in this category.</p>
                                <a class="view-all-category-btn" href="${categoryUrl}">View All ${categoryName}</a>
                            </div>
                        `;
                        categoriesContainer.appendChild(categoryDiv);
                    }).catch(error => {
                        alert('Error creating category: ' + error.message);
                    });
                }
            }, { signal: el.signal });
            categoriesContainer.appendChild(addCategoryBtn);
        });
    };

    const setupSearch = () => {
        const searchInput = el.inputs.id('world-search-input');
        const clearBtn = el.buttons.id('world-search-clear');
        const resultsContainer = el.divs.id('world-search-results');
        if (!searchInput || !resultsContainer) return;

        let debounceTimer: ReturnType<typeof setTimeout> | undefined;
        let searchSeq = 0;

        const clearSearch = () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            searchSeq++;
            searchInput.value = '';
            clearBtn?.classList.add('hidden');
            resultsContainer.innerHTML = '';
            resultsContainer.classList.add('hidden');
            categoriesContainer.classList.remove('hidden');
        };

        const renderResults = (query: string, entities: WorldEntity[]) => {
            resultsContainer.innerHTML = '';
            resultsContainer.classList.remove('hidden');
            categoriesContainer.classList.add('hidden');

            if (entities.length === 0) {
                const empty = document.createElement('p');
                empty.className = 'world-search-empty';
                empty.textContent = `No entries found for "${query}".`;
                resultsContainer.appendChild(empty);
                return;
            }

            const count = document.createElement('p');
            count.className = 'world-search-count';
            count.textContent = `${entities.length}${entities.length === 50 ? '+' : ''} matching ${entities.length === 1 ? 'entry' : 'entries'}`;
            resultsContainer.appendChild(count);

            const list = document.createElement('ul');
            list.className = 'world-search-list';

            entities.forEach(entity => {
                const category = entity.categories?.[0];
                const item = document.createElement('li');
                item.className = 'world-search-item';

                const link = document.createElement('a');
                link.className = 'world-search-link';
                link.href = category
                    ? `/many-worlds/world/${world.id}/category/${category.id}/entity/${entity.id}`
                    : `/many-worlds/world/${world.id}`;

                const header = document.createElement('div');
                header.className = 'world-search-item-header';

                const nameEl = document.createElement('strong');
                nameEl.textContent = entity.name;
                header.appendChild(nameEl);

                if (category) {
                    const badge = document.createElement('span');
                    badge.className = 'world-search-category';
                    badge.textContent = category.name;
                    header.appendChild(badge);
                }

                link.appendChild(header);

                if (entity.shortDescription) {
                    const desc = document.createElement('p');
                    desc.className = 'world-search-desc';
                    desc.textContent = entity.shortDescription;
                    link.appendChild(desc);
                }

                item.appendChild(link);
                list.appendChild(item);
            });

            resultsContainer.appendChild(list);
        };

        searchInput.addEventListener('input', () => {
            const query = searchInput.value.trim();
            clearBtn?.classList.toggle('hidden', !searchInput.value);

            if (debounceTimer) clearTimeout(debounceTimer);
            if (!query) {
                clearSearch();
                return;
            }

            const seq = ++searchSeq;
            debounceTimer = setTimeout(async () => {
                try {
                    const entities = await getData<WorldEntity[]>('/search-world-entities', {
                        worldId: world.id,
                        q: query
                    });
                    if (seq !== searchSeq) return;
                    renderResults(query, entities);
                } catch (error) {
                    if (seq !== searchSeq) return;
                    console.error('Error searching world entities:', error);
                }
            }, 250);
        }, { signal: el.signal });

        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && searchInput.value) {
                e.preventDefault();
                clearSearch();
            }
        }, { signal: el.signal });

        clearBtn?.addEventListener('click', () => {
            clearSearch();
            searchInput.focus();
        }, { signal: el.signal });
    };

    // --- Execution ---
    setupAdminDescription();
    setupSearch();
    await renderCategories();
    setupAdminCategories();
}