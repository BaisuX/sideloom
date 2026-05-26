import { App } from 'obsidian';
import { BoardData, BoardRow, ArchiveEntry, ColumnId } from '../types';
import { BOARD_FILE, ARCHIVES_DIR, BOARD_VERSION } from '../constants';

export class BoardDataManager {
	constructor(private app: App) {}

	async loadBoard(): Promise<BoardData> {
		try {
			const raw = await this.app.vault.adapter.read(BOARD_FILE);
			const data: BoardData = JSON.parse(raw);
			if (data.version !== BOARD_VERSION) {
				return this.createDefaultBoard();
			}
			return data;
		} catch {
			return this.createDefaultBoard();
		}
	}

	async saveBoard(data: BoardData): Promise<void> {
		data.updatedAt = new Date().toISOString();
		await this.app.vault.adapter.write(BOARD_FILE, JSON.stringify(data, null, 2));
	}

	async ensureDataDir(): Promise<void> {
		const dirs = ['data', ARCHIVES_DIR];
		for (const dir of dirs) {
			if (!(await this.app.vault.adapter.exists(dir))) {
				await this.app.vault.adapter.mkdir(dir);
			}
		}
	}

	createDefaultBoard(): BoardData {
		const emptyRow = (): BoardRow => ({ id: this.generateId(), item: '', note: '', status: '' });
		return {
			version: BOARD_VERSION,
			updatedAt: new Date().toISOString(),
			boardDate: this.todayStr(),
			columns: {
				next: [emptyRow()],
				project: [emptyRow()],
				inbox: [emptyRow()],
				schedule: [emptyRow()],
			},
			settings: { enabled: false, time: '00:00' },
		};
	}

	addRow(data: BoardData, columnId: ColumnId): BoardRow {
		const row: BoardRow = { id: this.generateId(), item: '', note: '', status: '' };
		data.columns[columnId].push(row);
		return row;
	}

	updateCell(data: BoardData, columnId: ColumnId, rowIndex: number, field: 'item' | 'note' | 'status', value: string): void {
		const row = data.columns[columnId][rowIndex];
		if (row) row[field] = value;
	}

	async archiveBoard(data: BoardData): Promise<string> {
		const archive: ArchiveEntry = {
			...JSON.parse(JSON.stringify(data)),
			archivedAt: new Date().toISOString(),
			sourceBoardDate: data.boardDate,
		};
		await this.ensureDataDir();

		let filename = `${data.boardDate}.json`;
		if (await this.app.vault.adapter.exists(`${ARCHIVES_DIR}/${filename}`)) {
			const now = new Date();
			const hh = String(now.getHours()).padStart(2, '0');
			const mm = String(now.getMinutes()).padStart(2, '0');
			const ss = String(now.getSeconds()).padStart(2, '0');
			filename = `${data.boardDate}T${hh}${mm}${ss}.json`;
		}

		await this.app.vault.adapter.write(`${ARCHIVES_DIR}/${filename}`, JSON.stringify(archive, null, 2));
		return filename;
	}

	async listArchives(): Promise<string[]> {
		try {
			const files = await this.app.vault.adapter.list(ARCHIVES_DIR);
			return files.files
				.map((f: string) => f.replace(`${ARCHIVES_DIR}/`, ''))
				.filter((f: string) => f.endsWith('.json'))
				.sort()
				.reverse();
		} catch {
			return [];
		}
	}

	async loadArchive(filename: string): Promise<ArchiveEntry> {
		const raw = await this.app.vault.adapter.read(`${ARCHIVES_DIR}/${filename}`);
		return JSON.parse(raw) as ArchiveEntry;
	}

	generateId(): string {
		return crypto.randomUUID();
	}

	todayStr(): string {
		return new Date().toISOString().slice(0, 10);
	}
}
