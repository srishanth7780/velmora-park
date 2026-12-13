import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';

const BOWL_CAMERA = new THREE.Vector3(0, 86, 138);
const BOWL_TARGET = new THREE.Vector3(0, 6, 0);

/**
 * Smooth camera transition controller across all 3 stadium modes:
 * - Mode 1 ('bowl'): Orbitable overview around Velmora Park
 * - Mode 2 ('section'): Smooth fly-in framing the selected 3D section seat grid
 * - Mode 3 ('pov'): Smooth fly-in directly to eye-level [x,y,z] with 360° drag-to-look
 */
export function CameraRig({ mode, activeSection, activePov }) {
  const { camera } = useThree();
  const controlsRef = useRef(null);
  const desiredPos = useRef(BOWL_CAMERA.clone());
  const desiredTarget = useRef(BOWL_TARGET.clone());
  const isAnimating = useRef(false);

  useEffect(() => {
    if (mode === 'bowl') {
      desiredPos.current.copy(BOWL_CAMERA);
      desiredTarget.current.copy(BOWL_TARGET);
      isAnimating.current = true;
      return;
    }

    if (mode === 'section' && activeSection?.geometry) {
      const [cx, cy, cz] = activeSection.geometry.sectionCameraPos || [0, 26, 48];
      const [lx, ly, lz] = activeSection.geometry.sectionLookAt || [0, 6, 0];
      desiredPos.current.set(cx, cy, cz);
      desiredTarget.current.set(lx, ly, lz);
      isAnimating.current = true;
      return;
    }

    if (mode === 'pov' && activePov?.cameraPosition && activePov?.lookAt) {
      const [px, py, pz] = activePov.cameraPosition;
      const [lx, ly, lz] = activePov.lookAt;
      const eye = new THREE.Vector3(px, py, pz);
      const lookPoint = new THREE.Vector3(lx, ly, lz);
      // Place OrbitControls target 0.35m in front of the eye along the pitch sightline
      // so dragging rotates the camera cleanly 360° in place from the seat!
      const dir = lookPoint.clone().sub(eye).normalize();
      const povPivot = eye.clone().addScaledVector(dir, 0.35);

      desiredPos.current.copy(eye);
      desiredTarget.current.copy(povPivot);
      isAnimating.current = true;
    }
  }, [mode, activeSection, activePov]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const controls = controlsRef.current;

    if (isAnimating.current) {
      const lambda = mode === 'pov' ? 6.0 : 4.8;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.current.x, lambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.current.y, lambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.current.z, lambda, dt);

      if (controls) {
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.current.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.current.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.current.z, lambda, dt);
        controls.update();
      }

      const posDist = camera.position.distanceTo(desiredPos.current);
      const tgtDist = controls ? controls.target.distanceTo(desiredTarget.current) : 0;
      if (posDist < 0.08 && tgtDist < 0.08) {
        camera.position.copy(desiredPos.current);
        if (controls) {
          controls.target.copy(desiredTarget.current);
          controls.update();
        }
        isAnimating.current = false;
      }
    }
  });

  const isPov = mode === 'pov';

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={mode === 'section'}
      enableZoom={!isPov}
      rotateSpeed={isPov ? -0.45 : 0.65}
      minDistance={isPov ? 0.1 : mode === 'section' ? 8 : 55}
      maxDistance={isPov ? 0.6 : mode === 'section' ? 90 : 210}
      minPolarAngle={isPov ? 0.35 : 0.25}
      maxPolarAngle={isPov ? Math.PI - 0.35 : Math.PI / 2.08}
      onStart={() => {
        isAnimating.current = false;
      }}
    />
  );
}
