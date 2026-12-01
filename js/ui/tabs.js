// --- ONGLETS GÉNÉRIQUES ---
// Balisage attendu (aucun identifiant à déclarer en JS) :
//   <div class="tabs" role="tablist" data-tabs="groupe">
//       <button class="tab" role="tab" data-tab="a">…</button> …
//   </div>
//   <div class="tab-panel" role="tabpanel" data-tab-panel="groupe:a">…</div> …
// Ajouter un onglet = ajouter un bouton et un panneau portant le même nom.

/**
 * Active les onglets d'un groupe
 * @param {string} group : Nom du groupe (attribut data-tabs)
 * @param {Object} [options]
 * @param {Function} [options.onChange] : Appelée avec le nom de l'onglet affiché
 * @return {{select: Function, current: Function}} Contrôle du groupe d'onglets
 */
export function setupTabs(group, { onChange } = {}) {
    const list = document.querySelector(`[data-tabs="${group}"]`);
    const tabs = [...list.querySelectorAll("[data-tab]")];
    const panels = [...document.querySelectorAll(`[data-tab-panel^="${group}:"]`)];
    let current = null;

    /**
     * Affiche un onglet
     * @param {string} name : Nom de l'onglet (attribut data-tab)
     * @param {boolean} [focus=false] : Donne le focus au bouton de l'onglet
     */
    function select(name, focus = false) {
        current = name;
        tabs.forEach(tab => {
            const active = tab.dataset.tab === name;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", String(active));
            tab.tabIndex = active ? 0 : -1;
            if (active && focus) tab.focus();
        });
        panels.forEach(panel => { panel.hidden = panel.dataset.tabPanel !== `${group}:${name}`; });
        if (onChange) onChange(name);
    }

    tabs.forEach((tab, i) => {
        tab.addEventListener("click", () => select(tab.dataset.tab));
        // Navigation clavier entre les onglets (flèches gauche / droite)
        tab.addEventListener("keydown", e => {
            const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            select(tabs[(i + step + tabs.length) % tabs.length].dataset.tab, true);
        });
    });

    select(tabs[0].dataset.tab);
    return { select, current: () => current };
}
