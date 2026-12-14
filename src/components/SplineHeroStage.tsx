import Spline from '@splinetool/react-spline';
import {Component, useState, type ReactNode} from 'react';

const SPLINE_SCENE_URL = 'https://prod.spline.design/6jE5fR140H6-L4qM/scene.splinecode';

interface ErrorBoundaryState {
  hasError: boolean;
}

class SplineErrorBoundary extends Component<{children: ReactNode; fallback: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false};

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function SplineFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#040407]">
      <div className="h-44 w-44 rounded-full bg-indigo-500/20 blur-3xl" />
    </div>
  );
}

export default function SplineHeroStage() {
  const [loaded, setLoaded] = useState(false);

  return (
    <SplineErrorBoundary fallback={<SplineFallback />}>
      <div className="relative h-full w-full overflow-hidden bg-[#040407]">
        {!loaded ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-indigo-400" />
              <span className="font-mono text-xs tracking-widest text-zinc-500 uppercase">
                Memuat 3D...
              </span>
            </div>
          </div>
        ) : null}

        <div
          className={`h-full w-full transition-opacity duration-700 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <Spline
            scene={SPLINE_SCENE_URL}
            onLoad={() => setLoaded(true)}
            className="h-full w-full"
          />
        </div>
      </div>
    </SplineErrorBoundary>
  );
}
