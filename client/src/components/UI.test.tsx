import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge, EmptyState } from './UI';

describe('Shared UI components', () => {
  it('renders StatusBadge text accurately', () => {
    render(<StatusBadge status="PUBLISHED" />);
    expect(screen.getByText('PUBLISHED')).toBeInTheDocument();
  });

  it('renders EmptyState title and description', () => {
    render(<EmptyState title="No items" description="Upload a file to begin." />);
    expect(screen.getByText('No items')).toBeInTheDocument();
    expect(screen.getByText('Upload a file to begin.')).toBeInTheDocument();
  });
});
