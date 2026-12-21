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
