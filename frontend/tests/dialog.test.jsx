import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Modal } from '../src/components/ui/Modal.jsx';

it('cycles keyboard focus in both directions and restores the opener on close', async () => {
  const user = userEvent.setup();
  const close = vi.fn();
  const view = (open) => (
    <>
      <button>Open</button>
      <Modal isOpen={open} onClose={close} title="Delete issue">
        <button>Cancel</button>
      </Modal>
    </>
  );
  const { rerender } = render(view(false));
  const opener = screen.getByText('Open');
  opener.focus();
  rerender(view(true));
  expect(screen.getByRole('dialog')).toHaveFocus();
  await user.tab({ shift: true });
  expect(screen.getByText('Cancel')).toHaveFocus();
  await user.tab();
  expect(screen.getByLabelText('Close dialog')).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(close).toHaveBeenCalledOnce();
  rerender(view(false));
  expect(opener).toHaveFocus();
});
