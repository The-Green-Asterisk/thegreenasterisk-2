import { escapeHtml } from "@services/escape";
import { World } from "@entities";
import Helpers from "@services/helpers";

const worldTemplate = (world: World) => Helpers.html`
    <div id="world-content">
        <div id="world-description">
            <p>
                ${world.description || 'No description available for this world.'}
            </p>
        </div>
        <div id="world-search">
            <div class="world-search-input-wrap">
                <i class="fas fa-search world-search-icon" aria-hidden="true"></i>
                <input
                    id="world-search-input"
                    type="search"
                    placeholder="Search ${escapeHtml(world.name)} entries..."
                    aria-label="Search ${escapeHtml(world.name)} entries"
                />
                <button id="world-search-clear" type="button" class="hidden" aria-label="Clear search">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div id="world-search-results" class="hidden" aria-live="polite"></div>
        </div>
        <div id="world-categories">
            <p id="no-categories">No categories available for this world.</p>
        </div>
    </div>
`;

export default worldTemplate;
