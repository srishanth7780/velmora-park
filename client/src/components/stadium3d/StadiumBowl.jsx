import React, { useMemo, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { formatInr } from '../../utils/currency.js';

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Generates a lush procedural emerald grass pitch with mown stripes and crisp white lines.
 */
function usePitchTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 680;
    const ctx = canvas.getContext('2d');

    // Alternating mown emerald turf stripes
    const stripes = 16;
    const stripeW = canvas.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#116d3b' : '#157d44';
      ctx.fillRect(i * stripeW, 0, stripeW + 1, canvas.height);
    }

    // Crisp white pitch lines
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.lineWidth = 5;

    const padX = 42;
    const padY = 34;
    const pw = canvas.width - padX * 2;
    const ph = canvas.height - padY * 2;
    ctx.strokeRect(padX, padY, pw, ph);

    // Halfway line & center circle
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, padY);
    ctx.lineTo(canvas.width / 2, canvas.height - padY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, 6, 0, Math.PI * 2);
    ctx.fill();

    // Penalty areas (left & right)
    const boxW = 140;
    const boxH = 320;
    const sixW = 50;
    const sixH = 148;
    ctx.strokeRect(padX, (canvas.height - boxH) / 2, boxW, boxH);
    ctx.strokeRect(canvas.width - padX - boxW, (canvas.height - boxH) / 2, boxW, boxH);
    ctx.strokeRect(padX, (canvas.height - sixH) / 2, sixW, sixH);
    ctx.strokeRect(canvas.width - padX - sixW, (canvas.height - sixH) / 2, sixW, sixH);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

/**
 * Generates an illuminated glowing cyan/white VELMORA LED banner texture.
 */
function useVelmoraSignTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#061024';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Cyan LED top & bottom strips
    ctx.fillStyle = '#00d4ff';
    ctx.fillRect(0, 0, canvas.width, 10);
    ctx.fillRect(0, canvas.height - 10, canvas.width, 10);

    ctx.shadowColor = '#00d4ff';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#e0faff';
    ctx.font = '700 94px "Space Grotesk", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VELMORA PARK', canvas.width / 2, canvas.height / 2 + 4);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

/**
 * Builds a curved 3D sloped terraced wedge mesh matching a stadium section's exact arc & elevation.
 */
function buildSectionWedgeGeometry(section) {
  const { startDeg, endDeg, geometry } = section;
  const segments = Math.max(8, Math.round((endDeg - startDeg) / 4));
  const innerRx = geometry.innerRadiusX;
  const innerRz = geometry.innerRadiusZ;
  const outerRx = geometry.outerRadiusX;
  const outerRz = geometry.outerRadiusZ;
  const baseY = geometry.baseY - 0.6;
  const topY = geometry.topY;
  const floorY = Math.max(0.2, baseY - 2.4);

  const positions = [];
  const indices = [];

  // 4 rings of vertices along the arc:
  // 0: inner bottom, 1: inner top (front row), 2: outer top (back row), 3: outer bottom
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const rad = degToRad(startDeg + 0.55 + t * (endDeg - startDeg - 1.1));
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);

    positions.push(sin * innerRx, floorY, cos * innerRz);
    positions.push(sin * innerRx, baseY, cos * innerRz);
    positions.push(sin * outerRx, topY, cos * outerRz);
    positions.push(sin * outerRx, floorY, cos * outerRz);
  }

  for (let i = 0; i < segments; i += 1) {
    const a = i * 4;
    const b = (i + 1) * 4;

    // Sloped seating deck (1 -> 2)
    indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    // Front fascia wall (0 -> 1)
    indices.push(a + 0, a + 1, b + 1, a + 0, b + 1, b + 0);
    // Rear shell wall (2 -> 3)
    indices.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2);
  }

  // Side end-caps
  indices.push(0, 2, 1, 0, 3, 2);
  const last = segments * 4;
  indices.push(last + 0, last + 1, last + 2, last + 0, last + 2, last + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function SectionBlock({ section, isSelected, isDimmed, highlightedTier, onSelectSection, onHoverChange }) {
  const [hovered, setHovered] = useState(false);
  const wedgeGeometry = useMemo(() => buildSectionWedgeGeometry(section), [section]);

  const tierMatches = !highlightedTier || section.tier === highlightedTier;
  const activeGlow = hovered || isSelected;
  const soldOut = section.availableCount === 0;

  const baseColor = useMemo(() => {
    if (soldOut) return '#1e293b';
    if (section.tier === 'Club') return '#1c2b4a';
    if (section.tier === 'Upper') return '#0f203d';
    return '#102647';
  }, [section.tier, soldOut]);

  const emissiveColor = useMemo(() => {
    if (isSelected) return '#facc15';
    if (hovered) return '#00d4ff';
    if (soldOut) return '#020617';
    if (!tierMatches) return '#020617';
    return section.tier === 'Club' ? '#eab308' : '#00d4ff';
  }, [hovered, isSelected, soldOut, tierMatches, section.tier]);

  const emissiveIntensity = isSelected
    ? 0.58
    : hovered
      ? 0.72
      : !tierMatches
        ? 0.03
        : isDimmed
          ? 0.08
          : 0.22;

  return (
    <group>
      <mesh
        geometry={wedgeGeometry}
        castShadow
        receiveShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          onHoverChange?.(section);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
          onHoverChange?.(null);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectSection(section);
        }}
      >
        <meshStandardMaterial
          color={baseColor}
          emissive={emissiveColor}
          emissiveIntensity={emissiveIntensity}
          roughness={0.42}
          metalness={0.35}
          transparent={isDimmed && !isSelected}
          opacity={isDimmed && !isSelected ? 0.55 : 1}
        />
      </mesh>

      {activeGlow && !isDimmed && section.geometry?.center3D && (
        <Html
          position={[
            section.geometry.center3D[0],
            section.geometry.center3D[1] + 5.2,
            section.geometry.center3D[2],
          ]}
          center
          distanceFactor={125}
          style={{ pointerEvents: 'none' }}
        >
          <div className="min-w-[235px] rounded-xl border border-cyan-400/50 bg-[#070d1d]/95 px-3.5 py-2.5 text-left shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold tracking-wider text-cyan-300 uppercase">
                {section.sectionCode} · {section.stand}
              </span>
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200 uppercase">
                {section.tier} Tier
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-slate-200">{section.name}</p>
            <div className="mt-2 flex items-center justify-between border-t border-slate-800 pt-1.5 text-xs">
              <span className="text-emerald-300 font-semibold">
                {section.availableCount} seats open
              </span>
              <span className="font-display font-bold text-yellow-400">
                from {formatInr(section.minPrice)}
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

/**
 * Glowing elliptical LED fascia rings & architectural stadium roof truss.
 */
function StadiumArchitecture({ signTexture }) {
  const ledRings = useMemo(() => {
    const specs = [
      { rx: 58.2, rz: 41.2, y: 2.3, color: '#00d4ff', tube: 0.28 },
      { rx: 75.2, rz: 57.2, y: 12.0, color: '#facc15', tube: 0.32 },
      { rx: 85.2, rz: 66.2, y: 19.6, color: '#00d4ff', tube: 0.34 },
      { rx: 102.0, rz: 82.0, y: 31.5, color: '#1e3a5f', tube: 1.6 },
    ];

    return specs.map((spec) => {
      const pts = [];
      for (let i = 0; i <= 96; i += 1) {
        const a = (i / 96) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.sin(a) * spec.rx, spec.y, Math.cos(a) * spec.rz));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const geo = new THREE.TubeGeometry(curve, 128, spec.tube, 8, true);
      return { geo, color: spec.color };
    });
  }, []);

  const floodlightCorners = [
    [-82, 0, -64],
    [82, 0, -64],
    [-82, 0, 64],
    [82, 0, 64],
  ];

  return (
    <group>
      {/* Outer stadium obsidian base ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, 0]} receiveShadow>
        <circleGeometry args={[175, 64]} />
        <meshStandardMaterial color="#050914" roughness={0.95} />
      </mesh>

      {/* Dark pitch surround / technical apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow>
        <planeGeometry args={[124, 88]} />
        <meshStandardMaterial color="#091426" roughness={0.85} />
      </mesh>

      {/* Glowing LED fascia rings + roof canopy ring */}
      {ledRings.map((ring, idx) => (
        <mesh key={idx} geometry={ring.geo}>
          <meshStandardMaterial
            color={ring.color}
            emissive={ring.color}
            emissiveIntensity={idx < 3 ? 1.4 : 0.25}
            roughness={0.3}
          />
        </mesh>
      ))}

      {/* Illuminated VELMORA PARK stadium roof signage (North & South stands) */}
      <mesh position={[0, 34.5, -78]}>
        <planeGeometry args={[46, 8.2]} />
        <meshStandardMaterial
          map={signTexture}
          emissive="#00d4ff"
          emissiveMap={signTexture}
          emissiveIntensity={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 34.5, 78]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[46, 8.2]} />
        <meshStandardMaterial
          map={signTexture}
          emissive="#00d4ff"
          emissiveMap={signTexture}
          emissiveIntensity={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Four floodlight pylons */}
      {floodlightCorners.map(([fx, fy, fz], i) => (
        <group key={i} position={[fx, fy, fz]}>
          <mesh position={[0, 22, 0]}>
            <cylinderGeometry args={[0.9, 1.5, 44, 10]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 44.5, 0]}>
            <boxGeometry args={[7.5, 3.2, 2.2]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#bae6fd"
              emissiveIntensity={2.2}
            />
          </mesh>
        </group>
      ))}

      {/* Goal frames at East & West ends */}
      {[-51, 51].map((gx) => (
        <group key={gx} position={[gx, 0, 0]}>
          <mesh position={[0, 1.3, -3.7]}>
            <cylinderGeometry args={[0.09, 0.09, 2.6, 8]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0, 1.3, 3.7]}>
            <cylinderGeometry args={[0.09, 0.09, 2.6, 8]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0, 2.55, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.09, 7.5, 8]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function StadiumBowl({
  sections = [],
  mode,
  activeSectionCode,
  highlightedTier,
  onSelectSection,
  onHoverSection,
}) {
  const pitchTexture = usePitchTexture();
  const signTexture = useVelmoraSignTexture();

  return (
    <group>
      {/* Emerald Football Pitch */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[105, 68]} />
        <meshStandardMaterial map={pitchTexture} roughness={0.85} metalness={0.05} />
      </mesh>

      <StadiumArchitecture signTexture={signTexture} />

      {/* 24 Clickable 3D Stadium Sections */}
      {sections.map((section) => (
        <SectionBlock
          key={section.sectionCode}
          section={section}
          isSelected={section.sectionCode === activeSectionCode}
          isDimmed={mode === 'section' && section.sectionCode !== activeSectionCode}
          highlightedTier={highlightedTier}
          onSelectSection={onSelectSection}
          onHoverChange={onHoverSection}
        />
      ))}
    </group>
  );
}
