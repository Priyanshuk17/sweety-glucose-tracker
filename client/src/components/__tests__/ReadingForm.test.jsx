import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client.js';
import { getTodayDateString } from '../../constants/slots.js';
import { ReadingForm } from '../ReadingForm.jsx';

describe('ReadingForm', () => {
  const today = getTodayDateString();

  it('shows exact error when glucose value is missing', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm initialDate={today} onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: /add reading/i }));

    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows exact error when glucose value is out of range or decimal', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm initialDate={today} onSubmit={onSubmit} />);

    const valueInput = screen.getByLabelText(/glucose/i);
    const submitBtn = screen.getByRole('button', { name: /add reading/i });

    await user.type(valueInput, '35');
    await user.click(submitBtn);
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();

    await user.clear(valueInput);
    await user.type(valueInput, '650');
    await user.click(submitBtn);
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();

    await user.clear(valueInput);
    await user.type(valueInput, '120.5');
    await user.click(submitBtn);
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows exact error when date is in the future', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm initialDate={today} onSubmit={onSubmit} />);

    const dateInput = screen.getByLabelText(/date/i);
    await user.clear(dateInput);
    await user.type(dateInput, '2099-01-01');
    await user.type(screen.getByLabelText(/glucose/i), '110');
    await user.click(screen.getByRole('button', { name: /add reading/i }));

    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits valid reading as a number and resets value input', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    render(<ReadingForm initialDate={today} onSubmit={onSubmit} />);

    await user.selectOptions(screen.getByLabelText(/time slot/i), 'after_lunch');
    const valueInput = screen.getByLabelText(/glucose/i);
    await user.type(valueInput, '132');
    await user.click(screen.getByRole('button', { name: /add reading/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      date: today,
      slot: 'after_lunch',
      value: 132,
    });
    expect(valueInput).toHaveValue('');
  });

  it('pre-fills fields in edit mode and supports canceling', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onCancel = vi.fn();

    render(
      <ReadingForm
        editingReading={{
          id: 7,
          date: today,
          slot: 'after_dinner',
          value: 148,
        }}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
    );

    expect(screen.getByLabelText(/time slot/i)).toHaveValue('after_dinner');
    expect(screen.getByLabelText(/glucose/i)).toHaveValue('148');

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('displays server conflict error messages returned from onSubmit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiError('You already have an After lunch reading for this date.', {
        status: 409,
        errors: { slot: 'You already have an After lunch reading for this date.' },
      })
    );

    render(<ReadingForm initialDate={today} onSubmit={onSubmit} />);

    await user.selectOptions(screen.getByLabelText(/time slot/i), 'after_lunch');
    await user.type(screen.getByLabelText(/glucose/i), '145');
    await user.click(screen.getByRole('button', { name: /add reading/i }));

    const matches = await screen.findAllByText(
      'You already have an After lunch reading for this date.'
    );
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });
});
