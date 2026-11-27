import { describe, it, expect, vi } from 'vitest';
import {
  SHEET_SPREADSHEET_ID,
  SHEET_VENTA_BY_PRODUCT,
  sheetVentaFor,
  buildSheetRow,
  sheetSpreadsheetIdFromUrl,
  isTargetSheetUrl,
  gidFromSheetUrl,
  isSheetWebAppUrl,
  resolveSheetEntry,
  postSheetRow,
} from '../sheets.js';

// Link real del spreadsheet habilitado (el gid puede ser cualquiera).
const SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit?gid=584139336#gid=584139336';

describe('link del spreadsheet', () => {
  it('extrae el ID que identifica el archivo', () => {
    expect(sheetSpreadsheetIdFromUrl(SHEET_URL)).toBe(SHEET_SPREADSHEET_ID);
  });

  it('acepta el link con cualquier gid, con o sin query/hash', () => {
    expect(
      isTargetSheetUrl(
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit#gid=0',
      ),
    ).toBe(true);
    expect(
      isTargetSheetUrl(
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit?gid=123',
      ),
    ).toBe(true);
    expect(
      isTargetSheetUrl(
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/',
      ),
    ).toBe(true);
  });

  it('acepta la variante /u/<n>/d/ (cuenta múltiple)', () => {
    expect(
      isTargetSheetUrl(
        'https://docs.google.com/spreadsheets/u/1/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit',
      ),
    ).toBe(true);
  });

  it('rechaza otro spreadsheet, el form y URLs parecidas', () => {
    expect(
      isTargetSheetUrl(
        'https://docs.google.com/spreadsheets/d/OTRO_ID_QUE_NO_ES/edit',
      ),
    ).toBe(false);
    expect(isTargetSheetUrl('https://docs.google.com/forms/d/e/abc/viewform')).toBe(
      false,
    );
    // Prefijo del ID correcto + caracteres extra: no es el mismo archivo.
    expect(
      isTargetSheetUrl(
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0x/edit',
      ),
    ).toBe(false);
    expect(
      isTargetSheetUrl(
        'http://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit',
      ),
    ).toBe(false);
    expect(isTargetSheetUrl('')).toBe(false);
    expect(isTargetSheetUrl(undefined)).toBe(false);
  });

  it('lee el gid de la pestaña desde el hash o el query', () => {
    expect(gidFromSheetUrl(SHEET_URL)).toBe('584139336');
    expect(
      gidFromSheetUrl(
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit#gid=0',
      ),
    ).toBe('0');
    expect(
      gidFromSheetUrl(
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit?gid=42&range=A1',
      ),
    ).toBe('42');
    expect(
      gidFromSheetUrl(
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit',
      ),
    ).toBe('');
  });
});

describe('columna Venta', () => {
  it('marca pre sólo para los productos de prepago', () => {
    expect(sheetVentaFor('PREPAGO')).toBe('pre');
    expect(sheetVentaFor('PRE_ESIM')).toBe('pre');
  });

  it('marca pos para el resto de los productos', () => {
    ['POS_ESIM', 'POS_CAC', 'LN_ESIM', 'LN_CAC', 'ADIC_CAC'].forEach((key) => {
      expect(sheetVentaFor(key)).toBe('pos');
    });
  });

  it('tiene un valor para todos los productos (pre o pos)', () => {
    Object.keys(SHEET_VENTA_BY_PRODUCT).forEach((key) => {
      expect(['pre', 'pos']).toContain(SHEET_VENTA_BY_PRODUCT[key]);
    });
  });

  it('no inventa un valor para un producto desconocido', () => {
    expect(sheetVentaFor('OTRO')).toBe('');
  });
});

describe('buildSheetRow', () => {
  it('arma día dd/mm y hora HH:MM del momento', () => {
    const row = buildSheetRow({
      productKey: 'PREPAGO',
      chatId: '123456789',
      now: new Date(2026, 10, 24, 9, 5),
    });

    expect(row).toEqual({
      dia: '24/11',
      id: '123456789',
      hora: '09:05',
      venta: 'pre',
    });
  });

  it('usa formato de 24 horas y rellena con ceros', () => {
    const row = buildSheetRow({
      productKey: 'POS_ESIM',
      chatId: ' 987654321 ',
      now: new Date(2026, 0, 5, 13, 45),
    });

    expect(row.dia).toBe('05/01');
    expect(row.hora).toBe('13:45');
    expect(row.id).toBe('987654321');
    expect(row.venta).toBe('pos');
  });

  it('deja el ID vacío si no hay chat', () => {
    const row = buildSheetRow({ productKey: 'LN_CAC', chatId: '' });
    expect(row.id).toBe('');
  });
});

describe('resolveSheetEntry', () => {
  const now = new Date(2026, 10, 24, 13, 45);

  it('rechaza la pestaña que no es el spreadsheet habilitado', () => {
    const result = resolveSheetEntry({
      tabUrl: 'https://docs.google.com/forms/d/e/abc/viewform',
      productKey: 'POS_ESIM',
      chatId: '123456789',
      now,
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain('Sheet');
  });

  it('exige el ID del chat', () => {
    const result = resolveSheetEntry({
      tabUrl: SHEET_URL,
      productKey: 'POS_ESIM',
      chatId: '   ',
      now,
    });

    expect(result).toEqual({ ok: false, error: 'Falta el ID del chat.' });
  });

  it('exige un producto con valor pre/pos', () => {
    const result = resolveSheetEntry({
      tabUrl: SHEET_URL,
      productKey: 'OTRO',
      chatId: '123456789',
      now,
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain('producto');
  });

  it('arma el payload con la pestaña abierta', () => {
    const result = resolveSheetEntry({
      tabUrl: SHEET_URL,
      productKey: 'PRE_ESIM',
      chatId: '123456789',
      now,
    });

    expect(result.ok).toBe(true);
    expect(result.payload).toEqual({
      gid: '584139336',
      dia: '24/11',
      id: '123456789',
      hora: '13:45',
      venta: 'pre',
    });
  });

  it('manda gid vacío si el link no trae pestaña', () => {
    const result = resolveSheetEntry({
      tabUrl:
        'https://docs.google.com/spreadsheets/d/1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0/edit',
      productKey: 'POS_CAC',
      chatId: '123456789',
      now,
    });

    expect(result.payload.gid).toBe('');
  });
});

describe('isSheetWebAppUrl', () => {
  it('acepta la URL /exec del Web App', () => {
    expect(
      isSheetWebAppUrl(
        'https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/exec',
      ),
    ).toBe(true);
  });

  it('rechaza http, /dev y textos sueltos', () => {
    expect(
      isSheetWebAppUrl(
        'http://script.google.com/macros/s/AKfycbxxxxxxxx/exec',
      ),
    ).toBe(false);
    expect(
      isSheetWebAppUrl(
        'https://script.google.com/macros/s/AKfycbxxxxxxxx/dev',
      ),
    ).toBe(false);
    expect(isSheetWebAppUrl('https://script.google.com/')).toBe(false);
    expect(isSheetWebAppUrl('')).toBe(false);
  });
});

describe('postSheetRow', () => {
  const payload = {
    gid: '584139336',
    dia: '24/11',
    id: '123456789',
    hora: '13:45',
    venta: 'pos',
  };
  const url =
    'https://script.google.com/macros/s/AKfycbxxxxxxxx/exec';

  it('manda un POST text/plain con el JSON (evita el preflight)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ ok: true, hoja: 'Ventas' }),
    });

    const result = await postSheetRow(url, payload, fetchImpl);

    expect(result).toEqual({ ok: true, hoja: 'Ventas' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [calledUrl, options] = fetchImpl.mock.calls[0];
    expect(calledUrl).toBe(url);
    expect(options.method).toBe('POST');
    expect(options.headers['Content-Type']).toBe('text/plain;charset=utf-8');
    expect(JSON.parse(options.body)).toEqual(payload);
  });

  it('propaga el error que devuelve el script', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({ ok: false, error: 'Faltan datos (ID o Venta).' }),
    });

    const result = await postSheetRow(url, payload, fetchImpl);

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Faltan datos (ID o Venta).');
  });

  it('reporta un HTTP no-2xx', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => '',
    });

    const result = await postSheetRow(url, payload, fetchImpl);

    expect(result.ok).toBe(false);
    expect(result.error).toContain('500');
  });

  it('no lanza si no hay conexión', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network'));

    const result = await postSheetRow(url, payload, fetchImpl);

    expect(result.ok).toBe(false);
    expect(result.error).toContain('No se pudo conectar');
  });

  it('no lanza si la respuesta no es JSON', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => '<html>Error</html>',
    });

    const result = await postSheetRow(url, payload, fetchImpl);

    expect(result.ok).toBe(false);
    expect(result.error).toContain('inesperado');
  });
});
