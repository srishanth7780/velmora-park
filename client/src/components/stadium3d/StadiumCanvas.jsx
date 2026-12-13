import React, { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { CameraRig } from './CameraRig.jsx';
import { StadiumBowl } from './StadiumBowl.jsx';
import { SectionSeatGrid } from './SectionSeatGrid.jsx';

export function StadiumCanvas({
  mode,
  sections,
  activeSection,
  sectionSeats,
  selectedSeatIds,
  activePov,
  highlightedTier,
  onSelectSection,
  onHoverSection,
  onSelectSeatForPov,
}) {
  return (
    <div className="relative h-full w-full bg-[#050914]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 86, 138], fov: 46, near: 0.2, far: 750 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#050914']} />
        <fog attach="fog" args={['#050914', 180, 420]} />

        {/* Night-match stadium lighting rig */}
        <ambientLight intensity={0.55} color="#cbd5e1" />
        <hemisphereLight args={['#38bdf8', '#050914', 0.45]} />
        <directionalLight
          position={[75, 95, 60]}
          intensity={1.55}
          color="#f8fafc"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <directionalLight position={[-75, 70, -60]} intensity={0.85} color="#7dd3fc" />
        <pointLight position={[0, 42, 0]} intensity={1.8} distance={190} color="#e0f2fe" />

        <Suspense fallback={null}>
          <Stars radius={210} depth={60} count={1400} factor={3} saturation={0.2} fade speed={0.4} />

          <StadiumBowl
            sections={sections}
            mode={mode}
            activeSectionCode={activeSection?.sectionCode || null}
            highlightedTier={highlightedTier}
            onSelectSection={onSelectSection}
            onHoverSection={onHoverSection}
          />

          {(mode === 'section' || mode === 'pov') && sectionSeats.length > 0 && (
            <SectionSeatGrid
              seats={sectionSeats}
              selectedSeatIds={selectedSeatIds}
              activePovSeatId={activePov?.seatId || null}
              onSelectSeatForPov={onSelectSeatForPov}
            />
          )}

          <CameraRig mode={mode} activeSection={activeSection} activePov={activePov} />
        </Suspense>
      </Canvas>
    </div>
  );
}
