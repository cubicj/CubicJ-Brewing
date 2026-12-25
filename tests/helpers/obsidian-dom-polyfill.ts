/* eslint-disable @typescript-eslint/no-explicit-any */

function applyPolyfills(el: HTMLElement): HTMLElement {
	if ((el as any).__polyfilled) return el;
	(el as any).__polyfilled = true;

	(el as any).createDiv = function (this: HTMLElement, opts?: any) {
		const div = this.ownerDocument.createElement('div');
		applyOpts(div, opts);
		this.appendChild(div);
		return applyPolyfills(div);
	};

	(el as any).createEl = function (this: HTMLElement, tag: string, opts?: any) {
		const child = this.ownerDocument.createElement(tag);
		applyOpts(child, opts);
		this.appendChild(child);
		return applyPolyfills(child as HTMLElement);
	};

	(el as any).createSpan = function (this: HTMLElement, opts?: any) {
		const span = this.ownerDocument.createElement('span');
		applyOpts(span, opts);
		this.appendChild(span);
		return applyPolyfills(span);
	};

	(el as any).addClass = function (this: HTMLElement, ...classes: string[]) {
		this.classList.add(...classes);
	};

	(el as any).removeClass = function (this: HTMLElement, ...classes: string[]) {
		this.classList.remove(...classes);
	};

	(el as any).toggleClass = function (this: HTMLElement, classes: string | string[], value: boolean) {
		const classNames = Array.isArray(classes) ? classes : [classes];
		for (const className of classNames) this.classList.toggle(className, value);
	};

	(el as any).hasClass = function (this: HTMLElement, cls: string) {
		return this.classList.contains(cls);
	};

	(el as any).empty = function (this: HTMLElement) {
		while (this.firstChild) this.removeChild(this.firstChild);
	};

	(el as any).setCssStyles = function (this: HTMLElement, styles: Partial<CSSStyleDeclaration>) {
		Object.assign(this.style, styles);
	};

	(el as any).setCssProps = function (this: HTMLElement, props: Record<string, string>) {
		for (const [property, value] of Object.entries(props)) this.style.setProperty(property, value);
	};

	return el;
}

function applyOpts(el: HTMLElement, opts?: any) {
	if (!opts) return;
	if (opts.cls) el.className = opts.cls;
	if (opts.text) el.textContent = opts.text;
	if (opts.type && 'type' in el) (el as any).type = opts.type;
	if (opts.value && 'value' in el) (el as any).value = opts.value;
	if (opts.attr) {
		for (const [k, v] of Object.entries(opts.attr)) {
			el.setAttribute(k, v as string);
		}
	}
}

export function createContainer(): HTMLElement {
	const el = document.createElement('div');
	return applyPolyfills(el);
}

export function installElementPolyfills(doc: Document): void {
	const prototype = doc.defaultView?.HTMLElement.prototype ?? HTMLElement.prototype;
	if (!(prototype as any).createDiv) {
		applyPolyfills(prototype);
	}
}

export function installPolyfills(): void {
	installElementPolyfills(document);
	(globalThis as any).createEl = (tag: string) => applyPolyfills(document.createElement(tag));
	(globalThis as any).createSvg = (tag: string) =>
		applyPolyfills(document.createElementNS('http://www.w3.org/2000/svg', tag) as unknown as HTMLElement);
}
