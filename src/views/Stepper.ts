export interface StepperConfig {
	label: string;
	initial: number;
	min: number;
	max: number;
	step: number;
	format: (v: number) => string;
	pxPerStep: number;
	onChange?: (v: number) => void;
}

export function createStepper(
	container: HTMLElement,
	config: StepperConfig,
): {
	el: HTMLElement;
	getValue: () => number;
	setValue: (v: number, silent?: boolean) => void;
	destroy: () => void;
} {
	let value = config.initial;
	const group = container.createDiv({ cls: 'cubicj-stepper' });
	group.createEl('label', { text: config.label });
	const controls = group.createDiv({ cls: 'cubicj-stepper-controls' });

	const precision = Math.max(0, -Math.floor(Math.log10(config.step)));
	const round = (v: number) => parseFloat(v.toFixed(precision));
	const clamp = (v: number) => Math.max(config.min, Math.min(config.max, round(v)));
	const display = controls.createDiv({ cls: 'cubicj-stepper-value is-draggable' });
	let initialized = false;
	const update = () => {
		display.textContent = config.format(value);
		if (initialized) config.onChange?.(value);
	};

	const decBtn = controls.createEl('button', { text: '◀', cls: 'cubicj-stepper-btn' });
	controls.insertBefore(decBtn, display);
	decBtn.addEventListener('click', () => {
		value = clamp(value - config.step);
		update();
	});

	update();
	initialized = true;

	const incBtn = controls.createEl('button', { text: '▶', cls: 'cubicj-stepper-btn' });
	incBtn.addEventListener('click', () => {
		value = clamp(value + config.step);
		update();
	});

	let dragStartX = 0;
	let dragStartVal = 0;
	let dragDoc: Document | null = null;
	const onMove = (e: MouseEvent) => {
		const dx = e.clientX - dragStartX;
		const raw = dragStartVal + (dx / config.pxPerStep) * config.step;
		value = clamp(Math.round(raw / config.step) * config.step);
		update();
	};
	const onUp = () => {
		dragDoc?.removeEventListener('mousemove', onMove);
		dragDoc?.removeEventListener('mouseup', onUp);
		dragDoc = null;
		display.removeClass('is-dragging');
	};
	display.addEventListener('mousedown', (e: MouseEvent) => {
		e.preventDefault();
		if (dragDoc && dragDoc !== display.ownerDocument) onUp();
		dragStartX = e.clientX;
		dragStartVal = value;
		display.addClass('is-dragging');
		dragDoc = display.ownerDocument;
		dragDoc.addEventListener('mousemove', onMove);
		dragDoc.addEventListener('mouseup', onUp);
	});

	let editing = false;
	display.addEventListener('dblclick', () => {
		if (editing) return;
		editing = true;
		display.textContent = '';
		const input = display.createEl('input', { cls: 'cubicj-stepper-input' });
		input.type = 'number';
		input.step = 'any';
		input.value = String(value);
		input.focus();
		input.select();
		const commit = () => {
			if (!editing) return;
			editing = false;
			const parsed = parseFloat(input.value);
			if (!isNaN(parsed)) value = clamp(parsed);
			input.remove();
			update();
		};
		input.addEventListener('blur', commit);
		input.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') commit();
			if (e.key === 'Escape') {
				editing = false;
				input.remove();
				update();
			}
		});
	});

	return {
		el: group,
		getValue: () => value,
		setValue: (v: number, silent?: boolean) => {
			value = clamp(v);
			if (silent) display.textContent = config.format(value);
			else update();
		},
		destroy: () => {
			onUp();
			group.remove();
		},
	};
}
