/**
 * BaseComponent - Foundation for all Asterobia Web Components.
 * Provides Shadow DOM, shared styles, and reactive properties.
 *
 * Note: template() returns developer-controlled markup (never user input).
 * All dynamic values are escaped via textContent or setAttribute in afterRender().
 */
export class BaseComponent extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        /** @type {Object<string, *>} */
        this._props = {};
    }

    connectedCallback() {
        this._injectStyles();
        this.render();
    }

    disconnectedCallback() {
        // Override in subclasses for cleanup
    }

    /** Inject shared theme + component-specific styles into shadow root */
    _injectStyles() {
        const style = document.createElement('style');
        style.textContent = BaseComponent.sharedStyles + '\n' + (this.styles?.() || '');
        this.shadowRoot.prepend(style);
    }

    /**
     * Override in subclass to return component HTML.
     * SAFETY: Only return static markup. Dynamic values must be set
     * in afterRender() via textContent/setAttribute, never interpolated.
     * @returns {string}
     */
    template() { return ''; }

    /**
     * Override in subclass to return component-specific CSS.
     * @returns {string}
     */
    styles() { return ''; }

    /**
     * Re-render the component, preserving the style element.
     * Uses a template element for safe HTML parsing (no script execution).
     */
    render() {
        const style = this.shadowRoot.querySelector('style');
        const styleText = style?.textContent || '';
        // Clear shadow root
        while (this.shadowRoot.firstChild) {
            this.shadowRoot.removeChild(this.shadowRoot.firstChild);
        }
        if (styleText) {
            const s = document.createElement('style');
            s.textContent = styleText;
            this.shadowRoot.appendChild(s);
        }
        // Parse template via <template> element (safe — no script execution)
        const tpl = document.createElement('template');
        tpl.innerHTML = this.template(); // safe: developer-controlled static markup
        const content = document.createElement('div');
        content.classList.add('component-root');
        content.appendChild(tpl.content);
        this.shadowRoot.appendChild(content);
        this.afterRender();
    }

    /** Called after render - override for event binding and dynamic value injection. */
    afterRender() {}

    /**
     * Set a reactive property (triggers re-render on change).
     * @param {string} key
     * @param {*} value
     */
    setProp(key, value) {
        if (this._props[key] !== value) {
            this._props[key] = value;
            this.render();
        }
    }

    /**
     * Get a reactive property.
     * @param {string} key
     * @returns {*}
     */
    getProp(key) { return this._props[key]; }

    /** Shared CSS applied to all components, set via theme-loader. */
    static sharedStyles = '';
}
