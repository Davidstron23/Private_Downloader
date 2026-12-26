import { beforeEach, expect, it, vi } from 'vitest';
import { requestConversion } from './convertRequest';
import { invalidateLibrary } from './libraryCache';

vi.mock('./libraryCache', () => ({ invalidateLibrary: vi.fn() }));

class FakeXhr {
  static last: FakeXhr;
  upload: { onprogress?: (e: object) => void; onload?: () => void } = {};
  status = 0;
  responseText = '';
  onprogress?: () => void;
  onload?: () => void;
  onabort?: () => void;

  constructor() {
    FakeXhr.last = this;
  }
  open() {}
  send() {}
  abort() {
    this.onabort?.();
  }
  getResponseHeader() {
    return 'application/x-ndjson';
  }
  receive(event: object) {
    this.status = 200;
    this.responseText += `${JSON.stringify(event)}\n`;
    this.onprogress?.();
  }
}

function start() {
  const on = {
    onProgress: vi.fn(),
    onUploaded: vi.fn(),
    onDone: vi.fn(),
    onError: vi.fn(),
    onCancel: vi.fn(),
  };
  const cancel = requestConversion(new File(['x'], 'a.wav'), 'mp3', on);
  return { on, cancel, xhr: FakeXhr.last };
}

beforeEach(() => {
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  vi.mocked(invalidateLibrary).mockClear();
});

it('termina bien: avisa del progreso y da el resultado una sola vez', () => {
  const { on, xhr } = start();
  const result = { filename: 'a.mp3', path: 'a.mp3', sizeFormatted: '1 MB' };

  xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
  xhr.upload.onload?.();
  xhr.receive({ type: 'progress', percent: 40 });
  xhr.receive({ type: 'done', size: 1, ...result });
  xhr.onload?.();

  expect(on.onProgress.mock.calls).toEqual([
    ['uploading', 50],
    ['converting', 40],
  ]);
  expect(on.onUploaded).toHaveBeenCalledOnce();
  expect(on.onDone.mock.calls).toEqual([[result]]);
  expect(on.onError).not.toHaveBeenCalled();
  expect(invalidateLibrary).toHaveBeenCalledOnce();
});

it('error del servidor: llega su mensaje, con estado HTTP o dentro de la respuesta', () => {
  const rejected = start();
  rejected.xhr.status = 415;
  rejected.xhr.responseText = '{"error":"Formato no admitido"}';
  rejected.xhr.onload?.();
  expect(rejected.on.onError.mock.calls).toEqual([['Formato no admitido']]);

  const failed = start();
  failed.xhr.receive({ type: 'error', error: 'ffmpeg ha fallado' });
  failed.xhr.onload?.();
  expect(failed.on.onError.mock.calls).toEqual([['ffmpeg ha fallado']]);
  expect(invalidateLibrary).toHaveBeenCalledTimes(2);
});

it('respuesta cortada: se avisa de que se interrumpió', () => {
  const { on, xhr } = start();
  xhr.receive({ type: 'progress', percent: 40 });
  xhr.onload?.();

  expect(on.onError.mock.calls).toEqual([['La conversión se interrumpió']]);
  expect(on.onDone).not.toHaveBeenCalled();
  expect(invalidateLibrary).toHaveBeenCalledOnce();
});

it('cancelar no cuenta como error', () => {
  const { on, cancel } = start();
  cancel();

  expect(on.onCancel).toHaveBeenCalledOnce();
  expect(on.onError).not.toHaveBeenCalled();
  expect(invalidateLibrary).toHaveBeenCalledOnce();
});
