import { Component, ErrorInfo, ReactNode } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import { logClientError } from "@/utils/errors";

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logClientError(error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <ErrorState
          title="Unexpected error"
          description="We're working on a fix. Please refresh the page."
        />
      );
    }
    return this.props.children;
  }
}

