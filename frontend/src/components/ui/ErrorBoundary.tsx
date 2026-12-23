import { Component, type ReactNode } from 'react';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** For overlays: report the failure instead of drawing a card. */
  onError?: () => void;
}

/** Keeps the nav usable when one screen fails to load or draw. Give it a key to reset it. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.onError) return null;
    return (
      <Card>
        <EmptyState
          title="This screen could not be opened"
          description="Your trades are safe. Reload the page to try again."
        >
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </EmptyState>
      </Card>
    );
  }
}
