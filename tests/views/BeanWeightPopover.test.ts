// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BeanInfo } from '../../src/brew/types';
import type { VaultDataService } from '../../src/services/VaultDataService';
import { getActiveWeightPopover, openWeightPopover, type WeightPopoverHandle } from '../../src/views/BeanWeightPopover';
import { installElementPolyfills, installPolyfills } from '../helpers/obsidian-dom-polyfill';

vi.mock('../../src/i18n/index', () => ({ t: (key: string) => key, initI18n: vi.fn() }));

beforeAll(() => installPolyfills());
const openHandles: WeightPopoverHandle[] = [];
afterEach(() => {
	for (const handle of openHandles.splice(0)) handle?.close();
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

function bean(weight: number | null): BeanInfo {
	return { path: 'Beans/A.md', name: 'A', roaster: '', status: 'active', roastDate: null, weight };
}

function vaultData() {
	return {
		setWeight: vi.fn(async () => ({ ok: true as const, data: undefined })),
		setBeanStatus: vi.fn(async () => ({ ok: true as const, data: undefined })),
	} as unknown as VaultDataService & { setWeight: ReturnType<typeof vi.fn>; setBeanStatus: ReturnType<typeof vi.fn> };
}

function open(
	b: BeanInfo,
	vd: VaultDataService,
	getScale: (() => number | null) | null = null,
	options?: { inModal?: boolean },
	anchor: HTMLElement = document.body.createDiv(),
) {
	const onSave = vi.fn();
	const handle = openWeightPopover(anchor, b, vd, onSave, getScale, options);
	openHandles.push(handle);
	const popover = anchor.ownerDocument.querySelector<HTMLElement>('.bean-weight-popover');
	if (!popover) throw new Error('popover not rendered');
	return { popover, onSave, handle };
}

function clickAction(popover: HTMLElement, label: string) {
	const btn = Array.from(popover.querySelectorAll<HTMLButtonElement>('.bwp-action')).find((el) => el.textContent === label);
	if (!btn) throw new Error(`action ${label} not found`);
	btn.click();
}

async function flush() {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('openWeightPopover', () => {
	it('positions and handles outside clicks in the anchor window', () => {
		vi.useFakeTimers();
		const frame = document.body.createEl('iframe');
		const doc = frame.contentDocument!;
		const ownerWindow = doc.defaultView!;
		installElementPolyfills(doc);
		doc.head.createEl('style', { text: readFileSync('src/styles/base.css', 'utf8') });
		Object.defineProperty(ownerWindow, 'innerWidth', { value: 320 });
		Object.defineProperty(ownerWindow, 'innerHeight', { value: 240 });
		const mainFrame = vi.spyOn(window, 'requestAnimationFrame');
		const frames: FrameRequestCallback[] = [];
		vi.spyOn(ownerWindow, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
		const anchor = document.createElement('button');
		doc.body.appendChild(anchor);
		anchor.getBoundingClientRect = () => new ownerWindow.DOMRect(290, 60, 20, 20);
		const mainPopover = open(bean(0), vaultData()).popover;
		mainFrame.mockClear();

		const { popover, handle } = open(bean(0), vaultData(), null, { inModal: true }, anchor);
		popover.getBoundingClientRect = () => new ownerWindow.DOMRect(0, 0, 120, 170);
		expect(mainPopover.isConnected).toBe(false);
		expect(popover.parentElement).toBe(doc.body);
		expect(mainFrame).not.toHaveBeenCalled();
		expect(frames).toHaveLength(1);
		expect(ownerWindow.getComputedStyle(popover).opacity).toBe('0');
		frames[0](0);
		expect(ownerWindow.getComputedStyle(popover).opacity).toBe('1');
		expect(ownerWindow.getComputedStyle(popover).pointerEvents).toBe('auto');
		expect(popover.style.left).toBe('196px');
		expect(popover.style.top).toBe('66px');

		vi.advanceTimersByTime(0);
		const pointerDown = () => new ownerWindow.MouseEvent('pointerdown', { bubbles: true });
		const input = popover.querySelector('input')!;
		expect(input).toBeInstanceOf(ownerWindow.Node);
		expect(input).not.toBeInstanceOf(Node);
		input.dispatchEvent(pointerDown());
		anchor.dispatchEvent(pointerDown());
		expect(popover.isConnected).toBe(true);
		doc.body.dispatchEvent(pointerDown());
		expect(popover.isConnected).toBe(false);
		handle.close();
	});

	it('clears the open popover and cancels positioning when its window leaves', () => {
		vi.useFakeTimers();
		const frame = document.body.createEl('iframe');
		const doc = frame.contentDocument!;
		const ownerWindow = doc.defaultView!;
		installElementPolyfills(doc);
		vi.spyOn(ownerWindow, 'requestAnimationFrame').mockReturnValue(17);
		const cancelFrame = vi.spyOn(ownerWindow, 'cancelAnimationFrame');
		const addListener = vi.spyOn(doc, 'addEventListener');
		const { popover } = open(bean(0), vaultData(), null, {}, doc.body.createDiv());

		ownerWindow.dispatchEvent(new ownerWindow.Event('pagehide'));
		vi.advanceTimersByTime(0);

		expect(popover.isConnected).toBe(false);
		expect(getActiveWeightPopover()).toBeNull();
		expect(cancelFrame).toHaveBeenCalledWith(17);
		expect(addListener).not.toHaveBeenCalledWith('pointerdown', expect.any(Function));
	});

	it('closes a modal popover on Escape', () => {
		const { popover } = open(bean(0), vaultData(), null, { inModal: true });
		popover.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		expect(popover.isConnected).toBe(false);
	});

	it('sets the weight to the typed value', async () => {
		const vd = vaultData();
		const b = bean(100);
		const { popover, onSave } = open(b, vd);
		popover.querySelector<HTMLInputElement>('.bwp-input')!.value = '250';

		clickAction(popover, 'bean.settings');
		await flush();

		expect(vd.setWeight).toHaveBeenCalledWith('Beans/A.md', 250);
		expect(b.weight).toBe(250);
		expect(onSave).toHaveBeenCalledTimes(1);
		expect(document.querySelector('.bean-weight-popover')).toBeNull();
	});

	it('adds and uses relative to the current weight, clamping use at zero', async () => {
		const vd = vaultData();
		const addCase = open(bean(100.25), vd);
		addCase.popover.querySelector<HTMLInputElement>('.bwp-input')!.value = '20.1';
		clickAction(addCase.popover, 'bean.add');
		await flush();
		expect(vd.setWeight).toHaveBeenLastCalledWith('Beans/A.md', 120.4);

		const useCase = open(bean(10), vd);
		useCase.popover.querySelector<HTMLInputElement>('.bwp-input')!.value = '15';
		clickAction(useCase.popover, 'bean.use');
		await flush();
		expect(vd.setWeight).toHaveBeenLastCalledWith('Beans/A.md', 0);
	});

	it('ignores empty or negative input', async () => {
		const vd = vaultData();
		const { popover } = open(bean(100), vd);
		popover.querySelector<HTMLInputElement>('.bwp-input')!.value = '-1';
		clickAction(popover, 'bean.settings');
		await flush();
		expect(vd.setWeight).not.toHaveBeenCalled();
	});

	it('depleted marks the bean finished and clears the weight', async () => {
		const vd = vaultData();
		const b = bean(40);
		const { popover, onSave } = open(b, vd);

		popover.querySelector<HTMLButtonElement>('.bwp-depleted')!.click();
		await flush();

		expect(vd.setBeanStatus).toHaveBeenCalledWith('Beans/A.md', 'finished');
		expect(vd.setWeight).toHaveBeenCalledWith('Beans/A.md', null);
		expect(b.weight).toBeNull();
		expect(onSave).toHaveBeenCalledTimes(1);
	});

	it('shows the Auto button only when a scale weight is available', () => {
		const withScale = open(bean(0), vaultData(), () => 18.4);
		expect(withScale.popover.querySelector('.bwp-auto')).not.toBeNull();
		withScale.popover.querySelector<HTMLButtonElement>('.bwp-auto')!.click();
		expect(withScale.popover.querySelector<HTMLInputElement>('.bwp-input')!.value).toBe('18.4');

		document.body.innerHTML = '';
		const noScale = open(bean(0), vaultData(), () => null);
		expect(noScale.popover.querySelector('.bwp-auto')).toBeNull();
	});

	it('adds is-in-modal when opened with inModal', () => {
		const { popover } = open(bean(0), vaultData(), null, { inModal: true });
		expect(popover.classList.contains('is-in-modal')).toBe(true);
	});

	it('cancels deferred listener registration and closes idempotently', () => {
		vi.useFakeTimers();
		const addListener = vi.spyOn(document, 'addEventListener');
		const { handle } = open(bean(0), vaultData());

		handle.close();
		expect(document.querySelector('.bean-weight-popover')).toBeNull();
		expect(() => handle.close()).not.toThrow();

		vi.runAllTimers();
		expect(addListener).not.toHaveBeenCalledWith('pointerdown', expect.any(Function));
	});
});
