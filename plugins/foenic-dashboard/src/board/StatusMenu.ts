import { STATUS_ORDER } from '../constants';
import { statusLabel } from './StatusColors';

export class StatusMenu {
	el: HTMLDivElement;
	private onSelect: ((status: string) => void) | null = null;

	constructor() {
		this.el = document.createElement('div');
		this.el.className = 'foenic-dashboard-status-menu';
		this.el.setAttribute('role', 'menu');
		this.el.setAttribute('aria-label', '状态');

		for (const status of STATUS_ORDER) {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.dataset.v = status;
			btn.textContent = statusLabel(status);
			if (!status) btn.classList.add('status-empty-option');
			btn.addEventListener('click', (e) => {
				e.stopPropagation();
				this.onSelect?.(status);
				this.close();
			});
			this.el.appendChild(btn);
		}

		document.body.appendChild(this.el);

		this.onDocClick = this.onDocClick.bind(this);
		document.addEventListener('click', this.onDocClick);
	}

	/** 打开菜单，定位在 target 下方 */
	open(target: HTMLElement, onSelect: (status: string) => void): void {
		this.onSelect = onSelect;
		const rect = target.getBoundingClientRect();
		this.el.style.left = rect.left + 'px';
		this.el.style.top = (rect.bottom + 4) + 'px';
		this.el.classList.add('open');
	}

	/** 关闭菜单 */
	close(): void {
		this.el.classList.remove('open');
		this.onSelect = null;
	}

	/** 是否已打开 */
	isOpen(): boolean {
		return this.el.classList.contains('open');
	}

	/** 销毁 */
	destroy(): void {
		document.removeEventListener('click', this.onDocClick);
		this.el.remove();
	}

	private onDocClick(e: MouseEvent): void {
		if (!this.isOpen()) return;
		if (!this.el.contains(e.target as Node)) {
			this.close();
		}
	}
}
