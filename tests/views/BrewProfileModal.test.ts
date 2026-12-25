// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Platform, type App } from 'obsidian';
import { createContainer, installPolyfills } from '../helpers/obsidian-dom-polyfill';

const chartMocks = vi.hoisted(() => ({
	instances: [] as Array<{
		height: number;
		renderStatic: ReturnType<typeof vi.fn>;
		destroy: ReturnType<typeof vi.fn>;
	}>,
}));

vi.mock('../../src/views/BrewProfileChart', () => ({
	BrewProfileChart: class {
		renderStatic = vi.fn();
		destroy = vi.fn();

		constructor(
			_container: HTMLElement,
			readonly height: number,
		) {
			chartMocks.instances.push(this);
		}
	},
}));

vi.mock('../../src/i18n/index', () => ({
	t: (key: string) => key,
	initI18n: vi.fn(),
}));

import { BrewProfileModal, type ModalMode } from '../../src/views/BrewProfileModal';

beforeAll(() => installPolyfills());

beforeEach(() => {
	chartMocks.instances.length = 0;
	Platform.isDesktop = true;
	Platform.isMobile = false;
});

const points = [{ t: 0, w: 0 }];

function makeModal(mode: ModalMode = { type: 'expand', points }): BrewProfileModal {
	const modal = new BrewProfileModal({} as App, 'Bean', mode);
	const titleEl = createContainer();
	titleEl.setText = (text) => {
		titleEl.textContent = typeof text === 'string' ? text : text.textContent;
	};
	Object.defineProperty(modal, 'contentEl', { value: createContainer() });
	Object.defineProperty(modal, 'modalEl', { value: createContainer() });
	Object.defineProperty(modal, 'titleEl', { value: titleEl });
	return modal;
}

describe('BrewProfileModal chart cleanup', () => {
	it('destroys the current chart before replacing its content', async () => {
		const modal = makeModal();
		await modal.onOpen();
		const firstChart = chartMocks.instances[0];

		await modal.onOpen();

		expect(chartMocks.instances).toHaveLength(2);
		expect(firstChart.destroy).toHaveBeenCalledTimes(1);
	});

	it('destroys the current chart on close', async () => {
		const modal = makeModal();
		await modal.onOpen();
		const chart = chartMocks.instances[0];

		modal.onClose();

		expect(chart.destroy).toHaveBeenCalledTimes(1);
	});
});

describe('BrewProfileModal chart height in a pop-out window', () => {
	async function openInPopOut(innerHeight: number, mode?: ModalMode): Promise<BrewProfileModal> {
		const frame = document.body.createEl('iframe');
		const doc = frame.contentDocument!;
		Object.defineProperty(doc.defaultView!, 'innerHeight', { value: innerHeight });
		const modal = makeModal(mode);
		modal.modalEl.appendChild(modal.contentEl);
		doc.body.appendChild(modal.modalEl);
		await modal.onOpen();
		return modal;
	}

	afterEach(() => {
		document.body.innerHTML = '';
	});

	it.each([
		[600, 300],
		[1400, 500],
	])('uses half of a %ipx window, capped at 500px', async (innerHeight, expected) => {
		await openInPopOut(innerHeight);
		expect(chartMocks.instances[0].height).toBe(expected);
	});

	it('uses 60 percent of the window in chart mode', async () => {
		Platform.isMobile = true;
		const modal = await openInPopOut(600, {
			type: 'detail',
			record: { timestamp: '2026-01-01T00:00:00', bean: 'Bean', method: 'filter', profilePath: 'p.json' },
			profileStorage: { load: async () => ({ ok: true, data: points }) },
			equipment: { grinders: [] },
		} as unknown as ModalMode);
		const chartBtn = Array.from(modal.contentEl.querySelectorAll('button')).find((el) => el.textContent === 'modal.viewChart');
		chartBtn!.click();
		expect(chartMocks.instances[0].height).toBe(360);
	});
});
