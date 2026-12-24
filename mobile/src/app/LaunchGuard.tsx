/**
 * A crash leaves no empty page behind: the launch screen goes and the learner
 * is told what to do (mobile spec §8.8).
 */
import { Component, type ReactNode } from 'react';

import { finishLaunch } from '@/app/launch-screen';

export class LaunchGuard extends Component<
  { children?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    void finishLaunch({ now: true });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main
        className="flex h-full items-center justify-center p-6 text-center text-sm font-bold"
        role="alert"
      >
        Không mở được RiffEcho. Hãy đóng hẳn app rồi mở lại.
      </main>
    );
  }
}
