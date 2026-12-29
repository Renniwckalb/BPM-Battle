// --- MENU DES TUTORIELS ---
// Une carte par leçon (js/data/lessons.js) : numéro, ou coche si elle est terminée. La prochaine à faire est en vert.

import { DOM } from './dom.js';
import { LESSONS } from '../data/lessons.js';
import { getDoneLessons } from '../core/tutorialProgress.js';

/**
 * Crée les boutons des leçons
 * @param {function(string): void} onStart : Appelée avec l'identifiant de la leçon choisie
 */
export function setupTutorialMenu(onStart) {
    DOM.lessonList.replaceChildren(...LESSONS.map(({ id }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "lesson-card";
        button.dataset.lesson = id;
        const badge = document.createElement("span");
        badge.className = "lesson-badge";
        const text = document.createElement("span");
        text.className = "lesson-text";
        for (const [tag, part] of [["b", "title"], ["small", "desc"]]) {
            const el = document.createElement(tag);
            el.dataset.i18n = `tut_${id}_${part}`;
            text.append(el);
        }
        button.append(badge, text);
        button.addEventListener("click", () => onStart(id));
        return button;
    }));
    refreshTutorialMenu();
}

/** Met à jour les leçons terminées et la prochaine à faire */
export function refreshTutorialMenu() {
    const done = getDoneLessons();
    const next = LESSONS.find(lesson => !done.has(lesson.id))?.id;
    [...DOM.lessonList.children].forEach((button, i) => {
        const id = button.dataset.lesson;
        button.classList.toggle("done", done.has(id));
        button.classList.toggle("next", id === next);
        button.querySelector(".lesson-badge").textContent = done.has(id) ? "✓" : i + 1;
    });
}
