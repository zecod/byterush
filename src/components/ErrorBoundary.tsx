import { Component, type ReactNode } from "react";

interface Props {
  /** Shown in the fallback, e.g. "details". */
  area: string;
  children: ReactNode;
}

/** Keeps a rendering error in one part of the UI from blanking the whole window. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="error-boundary">
        <span className="error-text">The {this.props.area} view hit an error: {this.state.error.message}</span>
        <button className="btn" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
        <button className="btn ghost" onClick={() => location.reload()}>
          Reload the window
        </button>
      </div>
    );
  }
}
