import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FileDropzone } from '../components/imports/FileDropzone';

describe('FileDropzone Component', () => {
  it('renders dropzone container and instructions', () => {
    render(<FileDropzone onFileSelect={vi.fn()} />);

    expect(screen.getByText(/Drop broker trade log or browse/i)).toBeInTheDocument();
    expect(screen.getByText(/Supports MetaTrader 4 \/ MetaTrader 5/i)).toBeInTheDocument();
    expect(screen.getByText('Select File')).toBeInTheDocument();
  });

  it('validates supported file extension and calls onFileSelect', () => {
    const onFileSelect = vi.fn();
    const { container } = render(<FileDropzone onFileSelect={onFileSelect} />);

    const file = new File(['dummy content'], 'trades.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [file],
    });

    fireEvent.change(input);
    expect(onFileSelect).toHaveBeenCalledWith(file);
  });

  it('shows error message for unsupported file extensions', () => {
    const onFileSelect = vi.fn();
    const { container } = render(<FileDropzone onFileSelect={onFileSelect} />);

    const file = new File(['dummy content'], 'trades.pdf', {
      type: 'application/pdf',
    });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [file],
    });

    fireEvent.change(input);
    expect(onFileSelect).not.toHaveBeenCalled();
    expect(screen.getByText(/This file type cannot be read/i)).toBeInTheDocument();
  });
});
