// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { io, Socket } from 'socket.io-client';
import { expect, it, vi } from 'vitest';
import { useSocket } from './useSocket';

vi.mock('socket.io-client', async (importOriginal) => {
  const original = await importOriginal<typeof import('socket.io-client')>();
  return { ...original, io: vi.fn(original.io) };
});

it('el socket se conecta a la misma dirección que la página', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.createElement('div'));
  const Probe = () => {
    useSocket();
    return null;
  };

  act(() => root.render(createElement(Probe)));
  const socket = vi.mocked(io).mock.results[0].value as Socket;
  const { uri } = socket.io as unknown as { uri: string };
  act(() => root.unmount());
  vi.unstubAllGlobals();

  expect(new URL(uri).origin).toBe(window.location.origin);
});

it('download:prepare solo se emite con conexión y cuando la lista cambia', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  const root = createRoot(document.createElement('div'));
  let hook!: ReturnType<typeof useSocket>;
  const Probe = () => {
    hook = useSocket();
    return null;
  };

  act(() => root.render(createElement(Probe)));
  const socket = vi.mocked(io).mock.results.slice(-1)[0].value as Socket;
  const emit = vi.spyOn(socket, 'emit').mockImplementation(() => socket);
  const connect = () => act(() => socket.listeners('connect').forEach((listener) => listener()));
  const prepared = () =>
    emit.mock.calls.filter(([event]) => event === 'download:prepare').map(([, data]) => data.urls);
  const prepare = (...urls: string[]) => act(() => hook.prepareDownload(urls));

  prepare('a'); // sin conexión
  socket.connected = true;
  connect();
  prepare(); // vacía sin haber enviado nada
  prepare('a');
  prepare('a'); // repetida
  prepare(); // ya no quedan enlaces: el servidor tiene que cancelar
  prepare('a');
  connect(); // tras reconectar el servidor no sabe nada
  prepare('a');
  act(() => hook.startDownload(['b']));
  prepare('b'); // ya la tiene por la descarga

  expect(prepared()).toEqual([['a'], [], ['a'], ['a']]);
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it('al caerse el socket, lo que estaba en curso queda cancelado y la cola limpia', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.createElement('div'));
  let hook!: ReturnType<typeof useSocket>;
  const Probe = () => {
    hook = useSocket();
    return null;
  };

  act(() => root.render(createElement(Probe)));
  const socket = vi.mocked(io).mock.results.slice(-1)[0].value as Socket;
  vi.spyOn(socket, 'emit').mockImplementation(() => socket);
  const receive = (event: string, data?: unknown) =>
    act(() => socket.listeners(event).forEach((listener) => listener(data)));

  act(() => hook.startDownload(['a', 'b', 'c', 'd']));
  receive('queue:status', { total: 4, completed: 2, current: 3 });
  receive('download:complete', { url: 'a', filename: 'a.mp3', path: 'a.mp3', title: 'A' });
  receive('download:error', { url: 'b', error: 'falló' });
  receive('download:progress', { url: 'c', phase: 'downloading', percent: 40 });
  receive('disconnect');

  expect([...hook.downloads.values()].map((d) => d.phase)).toEqual([
    'complete',
    'error',
    'cancelled',
    'cancelled',
  ]);
  expect(hook.queueStatus).toBeNull();
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
