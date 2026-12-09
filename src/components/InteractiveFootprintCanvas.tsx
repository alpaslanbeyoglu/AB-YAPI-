import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MousePointer,
  Move,
  Plus,
  Trash2,
  RotateCcw,
  RotateCw,
  Maximize2,
  Grid,
  CheckCircle2,
  Sparkles,
  Compass,
  Home,
  Sliders,
  Eye,
  Info,
  ZoomIn,
  ZoomOut,
  Navigation,
  CornerDownRight,
  Ruler,
  Split,
  Crosshair,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  Building2,
  Check,
} from 'lucide-react';
import {
  PolygonPoint,
  AppTheme,
} from '../types';
import {
  POLYGON_PRESETS,
  calculatePolygonArea,
  calculatePolygonPerimeter,
  getPolygonEdges,
  getPolygonBounds,
  normalizePolygonAndAlignToGrid,
  validatePolygonFootprint,
  getSquareSvgViewportMetrics,
  clientCoordsToBaseSvg,
  clientCoordsToWorldMeters,
} from '../utils/footprintUtils';

export interface InteractiveFootprintCanvasProps {
  points?: PolygonPoint[];
  onChangePoints: (newPoints: PolygonPoint[]) => void;
  mainEntranceIndex?: number;
  flatsPerFloor?: number;
  theme?: AppTheme;
  compact?: boolean;
  selectedEdgeIndex?: number | null;
  onSelectEdgeIndex?: (index: number | null) => void;
}

export type CanvasToolMode = 'select' | 'addPoint' | 'pan';

export const InteractiveFootprintCanvas: React.FC<InteractiveFootprintCanvasProps> = ({
  points: propPoints,
  onChangePoints,
  mainEntranceIndex = 0,
  theme = 'light',
  compact = false,
  selectedEdgeIndex: propSelectedEdgeIndex,
  onSelectEdgeIndex,
}) => {
  const points = (propPoints && propPoints.length >= 3) ? propPoints : POLYGON_PRESETS.rectangle.points;
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const svgRef = useRef<SVGSVGElement>(null);
  const [canvasNotice, setCanvasNotice] = useState<{
    type: 'info' | 'warning' | 'success';
    message: string;
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showCanvasNotice = useCallback(
    (type: 'info' | 'warning' | 'success', message: string) => {
      setCanvasNotice({ type, message });
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = window.setTimeout(() => {
        setCanvasNotice(null);
      }, 5000);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Tool Modes: 'select' (default - points NEVER jump or add accidentally), 'addPoint' (only when clicked explicitly), 'pan'
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select');

  // Active selections
  const [selectedPointIndex, setSelectedPointIndex] = useState<number | null>(null);
  const [internalSelectedEdgeIndex, setInternalSelectedEdgeIndex] = useState<number | null>(null);
  const selectedEdgeIndex = propSelectedEdgeIndex !== undefined ? propSelectedEdgeIndex : internalSelectedEdgeIndex;
  const setSelectedEdgeIndex = (idx: number | null) => {
    setInternalSelectedEdgeIndex(idx);
    if (onSelectEdgeIndex) {
      onSelectEdgeIndex(idx);
    }
  };

  // Dragging state
  const [isDraggingPoint, setIsDraggingPoint] = useState<boolean>(false);
  const [draggedPointIndex, setDraggedPointIndex] = useState<number | null>(null);

  // History for Undo / Redo
  const [history, setHistory] = useState<PolygonPoint[][]>([points]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  // Push to history helper
  const commitPointsWithHistory = useCallback((newPts: PolygonPoint[]) => {
    setHistory(prev => {
      const next = prev.slice(0, historyIndex + 1);
      return [...next, newPts];
    });
    setHistoryIndex(prev => prev + 1);
    onChangePoints(newPts);
  }, [historyIndex, onChangePoints]);

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1;
      setHistoryIndex(newIdx);
      onChangePoints(history[newIdx]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIdx = historyIndex + 1;
      setHistoryIndex(newIdx);
      onChangePoints(history[newIdx]);
    }
  };

  // Snapping & Grid settings
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [gridStep, setGridStep] = useState<number>(0.5); // 0.5m default grid step

  // Zoom & Pan State
  const [zoom, setZoom] = useState<number>(1.0);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number }>({
    clientX: 0,
    clientY: 0,
    panX: 0,
    panY: 0,
  });

  // Flag to differentiate a genuine click from a pan drag release
  const hasMovedRef = useRef<boolean>(false);

  // Canvas coordinate system parameters: -18m to +18m
  const viewBoxSize = 36;
  const halfSize = viewBoxSize / 2;

  // Real-time geometric calculations & validation
  const area = calculatePolygonArea(points);
  const perimeter = calculatePolygonPerimeter(points);
  const edges = getPolygonEdges(points);
  const bounds = getPolygonBounds(points);
  const validation = validatePolygonFootprint(points, gridStep);

  // Helper to extract mouse/touch client coords safely
  const getClientCoords = (e: React.MouseEvent | React.TouchEvent | MouseEvent | TouchEvent) => {
    if ('touches' in e) {
      if (e.touches && e.touches.length > 0) {
        return { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY };
      }
      if ('changedTouches' in e && e.changedTouches && e.changedTouches.length > 0) {
        return { clientX: e.changedTouches[0].clientX, clientY: e.changedTouches[0].clientY };
      }
    }
    return { clientX: (e as any).clientX, clientY: (e as any).clientY };
  };

  // Convert client screen coordinates to meters in polygon world space
  const screenToMeters = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      if (!svgRef.current) return null;
      const rect = svgRef.current.getBoundingClientRect();
      return clientCoordsToWorldMeters(
        clientX,
        clientY,
        rect,
        viewBoxSize,
        panX,
        panY,
        zoom,
        snapToGrid,
        gridStep
      );
    },
    [snapToGrid, gridStep, viewBoxSize, zoom, panX, panY]
  );

  // Wheel zoom centered on cursor
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomIntensity = 0.08;
      const rect = svg.getBoundingClientRect();
      const baseSvg = clientCoordsToBaseSvg(e.clientX, e.clientY, rect, viewBoxSize);
      if (!baseSvg) return;

      const oldZoom = zoom;
      const wheel = e.deltaY < 0 ? 1 : -1;
      const newZoom = Math.max(0.6, Math.min(5.0, zoom + wheel * zoomIntensity));

      setPanX(prev => baseSvg.x - (baseSvg.x - prev) * (newZoom / oldZoom));
      setPanY(prev => baseSvg.y - (baseSvg.y - prev) * (newZoom / oldZoom));
      setZoom(newZoom);
    };

    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      svg.removeEventListener('wheel', handleWheel);
    };
  }, [zoom, panX, panY, viewBoxSize]);

  // Window-level dragging listener so fast mouse moves or drags never drop or misfire
  useEffect(() => {
    if (!isDraggingPoint && !isPanning) return;

    const handleWindowPointerMove = (e: PointerEvent) => {
      hasMovedRef.current = true;

      // Handle Point Dragging
      if (isDraggingPoint && draggedPointIndex !== null && draggedPointIndex < points.length) {
        const coords = screenToMeters(e.clientX, e.clientY);
        if (!coords) return;

        const updated = points.map((p, idx) => {
          if (idx === draggedPointIndex) {
            return { ...p, x: coords.x, y: coords.y };
          }
          return p;
        });
        onChangePoints(updated);
      }

      // Handle Pan
      if (isPanning) {
        if (!svgRef.current) return;
        const rect = svgRef.current.getBoundingClientRect();
        const metrics = getSquareSvgViewportMetrics(rect);
        if (!metrics) return;
        const deltaPxX = e.clientX - panStartRef.current.clientX;
        const deltaPxY = e.clientY - panStartRef.current.clientY;

        const deltaSvgX = (deltaPxX / metrics.renderedSize) * viewBoxSize;
        const deltaSvgY = (deltaPxY / metrics.renderedSize) * viewBoxSize;

        setPanX(panStartRef.current.panX + deltaSvgX);
        setPanY(panStartRef.current.panY + deltaSvgY);
      }
    };

    const handleWindowPointerUp = () => {
      if (isDraggingPoint) {
        setIsDraggingPoint(false);
        setDraggedPointIndex(null);
        // Save current state to history
        commitPointsWithHistory(points);
      }
      if (isPanning) {
        setIsPanning(false);
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
    };
  }, [
    isDraggingPoint,
    draggedPointIndex,
    isPanning,
    points,
    screenToMeters,
    commitPointsWithHistory,
    onChangePoints,
    viewBoxSize,
  ]);

  // Canvas Mouse Down: Starts pan in 'pan' or 'select' mode when not hitting a vertex
  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    hasMovedRef.current = false;
    panStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      panX,
      panY,
    };
    setIsPanning(true);
  };

  // Canvas Click: Only in 'addPoint' mode does clicking empty canvas insert a vertex!
  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    // If pointer was moved (dragging or panning), do not treat as click
    if (hasMovedRef.current) {
      hasMovedRef.current = false;
      return;
    }

    if (toolMode === 'select') {
      // In select mode, clicking empty canvas simply deselects active point/edge!
      // This prevents the common frustration of accidental points jumping into the polygon!
      setSelectedPointIndex(null);
      return;
    }

    if (toolMode === 'addPoint') {
      const coords = screenToMeters(e.clientX, e.clientY);
      if (!coords) return;

      // Find closest edge to insert after
      let closestEdgeIndex = 0;
      let minDistance = Infinity;

      for (let i = 0; i < points.length; i++) {
        const p1 = points[i];
        const p2 = points[(i + 1) % points.length];
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        const dist = Math.hypot(midX - coords.x, midY - coords.y);
        if (dist < minDistance) {
          minDistance = dist;
          closestEdgeIndex = i;
        }
      }

      const newPoint: PolygonPoint = {
        id: `p_${Date.now()}`,
        x: coords.x,
        y: coords.y,
      };

      const newPoints = [...points];
      newPoints.splice(closestEdgeIndex + 1, 0, newPoint);
      commitPointsWithHistory(newPoints);
      setSelectedPointIndex(closestEdgeIndex + 1);
      // Switch back to select mode automatically so subsequent clicks don't spawn more points accidentally
      setToolMode('select');
    }
  };

  // Start dragging a point
  const handlePointPointerDown = (index: number, e: React.PointerEvent) => {
    e.stopPropagation();
    hasMovedRef.current = false;
    setSelectedPointIndex(index);
    setDraggedPointIndex(index);
    setIsDraggingPoint(true);
  };

  // Split an edge at its exact midpoint (1-click fail-safe vertex addition)
  const handleSplitEdge = (edgeIdx: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const edge = edges[edgeIdx];
    if (!edge) return;

    let splitX = edge.midpoint.x;
    let splitY = edge.midpoint.y;
    if (snapToGrid) {
      splitX = Math.round(splitX / gridStep) * gridStep;
      splitY = Math.round(splitY / gridStep) * gridStep;
    }

    const newPoint: PolygonPoint = {
      id: `p_${Date.now()}`,
      x: splitX,
      y: splitY,
    };

    const newPoints = [...points];
    newPoints.splice(edgeIdx + 1, 0, newPoint);
    commitPointsWithHistory(newPoints);
    setSelectedPointIndex(edgeIdx + 1);
    setSelectedEdgeIndex(edgeIdx);
  };

  // Delete Vertex
  const handleDeletePoint = (index: number) => {
    if (points.length <= 3) {
      showCanvasNotice('warning', 'Poligon en az 3 köşeden oluşmalıdır. Daha fazla köşe silinemez.');
      return;
    }
    const newPoints = points.filter((_, idx) => idx !== index);
    commitPointsWithHistory(newPoints);
    setSelectedPointIndex(null);
  };

  // Manual Nudge of Selected Vertex
  const handleNudgePoint = (dx: number, dy: number) => {
    if (selectedPointIndex === null || selectedPointIndex >= points.length) return;
    const pt = points[selectedPointIndex];
    const newX = Math.round((pt.x + dx) * 10) / 10;
    const newY = Math.round((pt.y + dy) * 10) / 10;
    const newPoints = points.map((p, idx) =>
      idx === selectedPointIndex ? { ...p, x: newX, y: newY } : p
    );
    commitPointsWithHistory(newPoints);
  };

  // Direct Coordinate Input Change
  const handlePointCoordChange = (axis: 'x' | 'y', value: number) => {
    if (selectedPointIndex === null || selectedPointIndex >= points.length) return;
    if (isNaN(value)) return;
    const safeVal = Math.max(-25, Math.min(25, value));
    const newPoints = points.map((p, idx) =>
      idx === selectedPointIndex ? { ...p, [axis]: safeVal } : p
    );
    commitPointsWithHistory(newPoints);
  };

  // Geometric Normalization & Structural Grid Alignment
  const handleNormalizeAndAlign = () => {
    const { normalizedPoints, actionsTaken } = normalizePolygonAndAlignToGrid(points, {
      gridStep,
      angleSnapToleranceDeg: 10,
      minEdgeLength: 0.5,
    });
    commitPointsWithHistory(normalizedPoints);
    if (actionsTaken.length > 0) {
      showCanvasNotice(
        'success',
        `Geometrik doğrulama ve aks hizalaması tamamlandı: ${actionsTaken.join(' · ')}`
      );
    } else {
      showCanvasNotice(
        'info',
        `Geometrik form zaten ${gridStep} m yapısal aks ızgarası ile uyumludur.`
      );
    }
  };

  // Convert points to SVG polygon points string
  const polygonPointsStr = points.map(p => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-3">
      {/* 🧭 TOP HEADER: AREA, PERIMETER, STATUS & TOOL MODES */}
      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-900/90 rounded-xl border border-slate-800 text-white shadow-inner">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5 text-indigo-400" />
              <span>{points.length} Köşe • {area.toFixed(1)} m²</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
              ({bounds.width.toFixed(1)}m × {bounds.depth.toFixed(1)}m)
            </span>
          </div>

          {/* Quick Tools */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setToolMode('select')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                toolMode === 'select' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="Seç & Düzenle"
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Seç</span>
            </button>

            <button
              type="button"
              onClick={() => setToolMode('addPoint')}
              aria-pressed={toolMode === 'addPoint'}
              className={`min-h-8 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                toolMode === 'addPoint' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="+ Nokta Ekle (Çizim alanına tıklayarak yeni köşe ekleyin)"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">+ Nokta</span>
            </button>

            <button
              type="button"
              onClick={() => setToolMode('pan')}
              aria-pressed={toolMode === 'pan'}
              aria-label="Tuvali kaydır"
              className={`min-h-8 min-w-8 px-2 py-1 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                toolMode === 'pan' ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="Tuvali Kaydır"
            >
              <Move className="w-3.5 h-3.5" />
            </button>

            <div className="w-[1px] h-4 bg-slate-700 mx-0.5" />

            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              aria-label="Geri al"
              className="min-h-8 min-w-8 p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              title="Geri Al"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              aria-label="İleri al"
              className="min-h-8 min-w-8 p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              title="İleri Al"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleNormalizeAndAlign}
              className="min-h-8 px-2.5 py-1 rounded-lg text-xs font-bold text-indigo-300 bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-700/60 flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              title="Aksa Hizala & 90° Dikleştir"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span>Hizala</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border shadow-xs ${
            isDark
              ? 'bg-slate-900 border-slate-800 text-slate-100'
              : isGray
              ? 'bg-white border-slate-300 text-slate-900'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-200">
              <Ruler className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-800">
                  2D Akıllı Poligon Taban Çizim Editörü
                </span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                  validation.isValid
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  {points.length} Köşe • {area.toFixed(1)} m²
                </span>
              </div>
              <span className="text-xs text-slate-500">
                Çevre: <b className="text-slate-700">{perimeter.toFixed(1)}m</b> • Boyutlar:{' '}
                <b className="text-slate-700">{bounds.width.toFixed(1)}m × {bounds.depth.toFixed(1)}m</b>
              </span>
            </div>
          </div>

          {/* PRIMARY TOOL MODE SELECTOR BAR */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => setToolMode('select')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                toolMode === 'select'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
              title="Seç ve Taşı Modu: Köşeleri ve kenarları seçin veya sürükleyin. Boşluğa tıklamak yanlışlıkla nokta eklemez!"
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span>Seç & Düzenle</span>
            </button>

            <button
              type="button"
              onClick={() => setToolMode('addPoint')}
              aria-pressed={toolMode === 'addPoint'}
              className={`min-h-9 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                toolMode === 'addPoint'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
              title="Serbest Nokta Ekleme Modu: Çizim alanına tıklayarak yeni köşe noktası ekleyin."
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>+ Nokta Ekle</span>
            </button>

            <button
              type="button"
              onClick={() => setToolMode('pan')}
              aria-pressed={toolMode === 'pan'}
              className={`min-h-9 px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                toolMode === 'pan'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
              title="Çizim alanını kaydırmak için tuvali sürükleyin"
            >
              <Move className="w-3.5 h-3.5" />
              <span>Kaydır</span>
            </button>

            <div className="w-[1px] h-5 bg-slate-300 mx-1" />

            {/* UNDO / REDO */}
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              aria-label="Geri al"
              className="min-h-9 min-w-9 p-1.5 rounded-lg text-slate-700 hover:bg-white disabled:opacity-30 transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              title="Geri Al (Undo)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              aria-label="İleri al"
              className="min-h-9 min-w-9 p-1.5 rounded-lg text-slate-700 hover:bg-white disabled:opacity-30 transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              title="İleri Al (Redo)"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <div className="w-[1px] h-5 bg-slate-300 mx-1" />

            {/* Aksa Hizala & Dikleştir */}
            <button
              type="button"
              onClick={handleNormalizeAndAlign}
              className="min-h-9 px-2.5 py-1.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              title="Köşeleri 90° ve 45° dik açılara bağlar, çakışan noktaları temizler."
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Aksa Hizala</span>
            </button>
          </div>
        </div>
      )}

      {canvasNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium ${
            canvasNotice.type === 'warning'
              ? isDark
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
              : canvasNotice.type === 'success'
              ? isDark
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : isDark
              ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-200'
              : 'bg-indigo-50 border-indigo-200 text-indigo-900'
          }`}
        >
          <span>{canvasNotice.message}</span>
          <button
            type="button"
            onClick={() => setCanvasNotice(null)}
            className="text-xs font-bold underline shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
          >
            Kapat
          </button>
        </div>
      )}

      {/* FULL-WIDTH 2D POLYGON DRAWING CANVAS */}
      <div className="w-full space-y-3">
          {/* ⚠️ TOOLBAR ACTIVE MODE NOTIFICATION BANNER */}
          {toolMode === 'addPoint' && (
        <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-900 animate-fadeIn">
          <div className="flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-emerald-600 animate-spin" />
            <span>
              <b>Nokta Ekleme Modu Aktif:</b> Çizim üzerinde istediğiniz konuma tıklayarak yeni köşe ekleyin. Ekledikten sonra otomatik olarak Seçim moduna dönülür.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setToolMode('select')}
            className="px-2 py-0.5 bg-emerald-600 text-white rounded font-bold hover:bg-emerald-700 text-[11px]"
          >
            İptal Et
          </button>
        </div>
      )}

      {/* 🖥️ MAIN CANVAS & DRAWING STAGE */}
      <div className="relative w-full rounded-2xl overflow-hidden border border-slate-700/80 bg-slate-950 shadow-inner">
        {/* SVG Drawing Surface */}
        <div className={`w-full relative select-none ${
          compact
            ? 'aspect-[4/3] sm:aspect-[16/11] min-h-[320px] max-h-[460px]'
            : 'aspect-[16/10] min-h-[380px] max-h-[560px]'
        }`}>
          <svg
            ref={svgRef}
            viewBox={`${-halfSize} ${-halfSize} ${viewBoxSize} ${viewBoxSize}`}
            className={`w-full h-full ${
              toolMode === 'addPoint'
                ? 'cursor-crosshair'
                : toolMode === 'pan' || isPanning
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-default'
            }`}
            onPointerDown={handleCanvasPointerDown}
            onClick={handleCanvasClick}
          >
            <defs>
              {/* 1-meter minor grid pattern */}
              <pattern id="grid-1m" width="1" height="1" patternUnits="userSpaceOnUse">
                <path d="M 1 0 L 0 0 0 1" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.04" />
              </pattern>
              {/* 5-meter major grid pattern */}
              <pattern id="grid-5m" width="5" height="5" patternUnits="userSpaceOnUse">
                <rect width="5" height="5" fill="url(#grid-1m)" />
                <path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="0.08" />
              </pattern>
              {/* Diagonal architectural building hatch */}
              <pattern id="hatch-arch" width="1.2" height="1.2" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="1.2" stroke="rgba(99, 102, 241, 0.28)" strokeWidth="0.16" />
              </pattern>
            </defs>

            {/* Transform Container with Pan & Zoom */}
            <g transform={`translate(${panX}, ${panY}) scale(${zoom})`}>
              {/* Infinite Grid Background */}
              <rect x="-150" y="-150" width="300" height="300" fill="#0f172a" />
              <rect x="-150" y="-150" width="300" height="300" fill="url(#grid-5m)" />

              {/* World Axes (X=0, Y=0 in meters) */}
              <line x1="-150" y1="0" x2="150" y2="0" stroke="rgba(255,255,255,0.18)" strokeWidth="0.06" strokeDasharray="0.4,0.4" />
              <line x1="0" y1="-150" x2="0" y2="150" stroke="rgba(255,255,255,0.18)" strokeWidth="0.06" strokeDasharray="0.4,0.4" />

              {/* Filled Building Polygon Footprint + Architectural Hatch */}
              <polygon
                points={polygonPointsStr}
                fill={validation.isValid ? 'rgba(99, 102, 241, 0.18)' : 'rgba(239, 68, 68, 0.18)'}
                stroke="none"
                className="pointer-events-none"
              />
              <polygon
                points={polygonPointsStr}
                fill="url(#hatch-arch)"
                stroke="none"
                className="pointer-events-none"
              />

              {/* 🚪 MAIN BUILDING ENTRANCE AWNING & ENTRY ARROW */}
              {(() => {
                const entranceEdge = edges[mainEntranceIndex];
                if (!entranceEdge) return null;

                const p1 = entranceEdge.start;
                const p2 = entranceEdge.end;
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const len = Math.hypot(dx, dy);
                if (len < 0.1) return null;

                // Outward normal vector
                const nx = dy / len;
                const ny = -dx / len;

                const midX = entranceEdge.midpoint.x;
                const midY = entranceEdge.midpoint.y;

                return (
                  <g key="main-entrance-portal" className="pointer-events-none">
                    {/* Entrance steps / ramp outside */}
                    <line
                      x1={midX - (dx / len) * 1.6 + nx * 0.3}
                      y1={midY - (dy / len) * 1.6 + ny * 0.3}
                      x2={midX + (dx / len) * 1.6 + nx * 0.3}
                      y2={midY + (dy / len) * 1.6 + ny * 0.3}
                      stroke="#22c55e"
                      strokeWidth="0.25"
                    />

                    {/* High-visibility Entrance Canopy Badge */}
                    <g transform={`translate(${midX + nx * 1.4}, ${midY + ny * 1.4})`}>
                      <rect
                        x="-3.0"
                        y="-0.65"
                        width="6.0"
                        height="1.3"
                        rx="0.3"
                        fill="#15803d"
                        stroke="#86efac"
                        strokeWidth="0.1"
                      />
                      <text
                        x="0"
                        y="0.25"
                        fill="#ffffff"
                        fontSize="0.52"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        🚪 BİNA ANA GİRİŞİ
                      </text>
                    </g>

                    {/* Inward direction entrance arrow */}
                    <line
                      x1={midX + nx * 0.8}
                      y1={midY + ny * 0.8}
                      x2={midX - nx * 1.2}
                      y2={midY - ny * 1.2}
                      stroke="#4ade80"
                      strokeWidth="0.18"
                      strokeDasharray="0.3,0.2"
                    />
                  </g>
                );
              })()}

              {/* 📏 POLYGON EDGES WITH DIRECT LENGTH LABELS & MIDPOINT SPLIT BUTTONS */}
              {edges.map((edge, idx) => {
                const isEntrance = idx === mainEntranceIndex;
                const isSelected = selectedEdgeIndex === idx;

                return (
                  <g key={`edge-${idx}`}>
                    {/* Edge Main Line (Click to select edge) */}
                    <line
                      x1={edge.start.x}
                      y1={edge.start.y}
                      x2={edge.end.x}
                      y2={edge.end.y}
                      stroke={
                        isEntrance
                          ? '#22c55e'
                          : isSelected
                          ? '#a855f7'
                          : '#38bdf8'
                      }
                      strokeWidth={isSelected ? '0.45' : isEntrance ? '0.38' : '0.28'}
                      strokeLinecap="round"
                      className="cursor-pointer transition-all hover:stroke-indigo-400"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeIndex(idx);
                      }}
                    />

                    {/* Edge Midpoint Interactive Cluster */}
                    <g transform={`translate(${edge.midpoint.x}, ${edge.midpoint.y})`}>
                      {/* Length Badge Circle */}
                      <g
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdgeIndex(idx);
                        }}
                      >
                        <circle
                          r="0.9"
                          fill={
                            isEntrance
                              ? '#15803d'
                              : isSelected
                              ? '#7e22ce'
                              : '#1e293b'
                          }
                          stroke={isSelected ? '#d8b4fe' : '#94a3b8'}
                          strokeWidth="0.08"
                        />
                        <text
                          x="0"
                          y="0.25"
                          fill="#ffffff"
                          fontSize="0.5"
                          fontWeight="bold"
                          textAnchor="middle"
                        >
                          {edge.length}m
                        </text>
                      </g>

                      {/* ➕ Quick Edge Split Button (Adds Point Right Here Without Slipping!) */}
                      {toolMode === 'select' && (
                        <g
                          transform="translate(1.4, -0.4)"
                          className="cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
                          onClick={(e) => handleSplitEdge(idx, e)}
                        >
                          <circle r="0.45" fill="#10b981" stroke="#ffffff" strokeWidth="0.06" />
                          <text x="0" y="0.18" fill="#ffffff" fontSize="0.5" fontWeight="bold" textAnchor="middle">
                            +
                          </text>
                        </g>
                      )}
                    </g>
                  </g>
                );
              })}

              {/* 🎯 VERTEX CONTROL POINTS (DRAGGABLE WITH POINTER LOCK) */}
              {points.map((p, idx) => {
                const isSelected = selectedPointIndex === idx;

                return (
                  <g
                    key={`point-${p.id || idx}`}
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => handlePointPointerDown(idx, e)}
                  >
                    {/* Outer Glow Halo */}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isSelected ? '1.1' : '0.8'}
                      fill={isSelected ? 'rgba(168, 85, 247, 0.45)' : 'rgba(255, 255, 255, 0.18)'}
                    />
                    {/* Core Point Dot */}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r="0.48"
                      fill={isSelected ? '#a855f7' : '#ffffff'}
                      stroke="#0f172a"
                      strokeWidth="0.12"
                    />
                    {/* Point Index Label (K1, K2...) */}
                    <text
                      x={p.x}
                      y={p.y - 0.75}
                      fill={isSelected ? '#d8b4fe' : '#94a3b8'}
                      fontSize="0.58"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      K{idx + 1}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Static Compass Overlay (Cardinal Directions) */}
            <g className="pointer-events-none opacity-40">
              <text x="0" y={`-${halfSize - 1.2}`} fill="#94a3b8" fontSize="0.95" fontWeight="bold" textAnchor="middle">
                ▲ KUZEY / ARKA PARSEL
              </text>
              <text x="0" y={`${halfSize - 0.8}`} fill="#818cf8" fontSize="0.95" fontWeight="bold" textAnchor="middle">
                ▼ GÜNEY / ÖN CEPHE
              </text>
            </g>
          </svg>

          {/* Floating Navigation Controls (Zoom / Center / Reset) */}
          <div className="absolute top-3 right-3 flex flex-col gap-1.5 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-700 shadow-xl">
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(5.0, z + 0.25))}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 rounded-lg text-slate-200 transition-colors"
              title="Yakınlaştır (+)"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(0.6, z - 0.25))}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 rounded-lg text-slate-200 transition-colors"
              title="Uzaklaştır (-)"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPanX(-bounds.centerX);
                setPanY(-bounds.centerY);
                const maxDim = Math.max(bounds.width, bounds.depth);
                if (maxDim > 0) {
                  setZoom(Math.max(0.7, Math.min(2.0, (viewBoxSize * 0.7) / maxDim)));
                }
              }}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 rounded-lg text-amber-400 transition-colors"
              title="Modeli Ortala / Sığdır"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1.0);
                setPanX(0);
                setPanY(0);
              }}
              className="px-1.5 py-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 active:bg-slate-600 rounded-lg text-indigo-300 transition-colors text-center"
              title="Birebir Ölçek (1:1)"
            >
              1:1
            </button>
          </div>

          {/* Grid Snap & Tolerance Floating Bar */}
          <div className="absolute top-3 left-3 flex items-center gap-2 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-700 shadow-xl text-xs text-slate-300">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={snapToGrid}
                onChange={(e) => setSnapToGrid(e.target.checked)}
                className="w-3.5 h-3.5 accent-indigo-500 cursor-pointer rounded"
              />
              <span className="text-[11px] font-semibold">Izgaraya Yapış:</span>
            </label>
            <select
              value={gridStep}
              onChange={(e) => setGridStep(parseFloat(e.target.value) || 0.5)}
              className="bg-slate-800 border border-slate-700 text-slate-200 text-[11px] rounded px-1.5 py-0.5"
            >
              <option value={0.25}>0.25m</option>
              <option value={0.5}>0.5m (Standart)</option>
              <option value={1.0}>1.0m (Kaba)</option>
            </select>
          </div>

          {/* Selected Vertex Fine-Tuning Overlay Bar */}
          {selectedPointIndex !== null && selectedPointIndex < points.length && (
            <div className="absolute bottom-3 left-3 right-3 sm:right-auto flex flex-wrap items-center gap-2 bg-slate-900/95 backdrop-blur-md p-2.5 rounded-xl border border-purple-500/50 shadow-2xl animate-fadeIn">
              <span className="text-xs font-bold text-purple-300 px-1">
                📍 Köşe K{selectedPointIndex + 1} Koordinatları:
              </span>

              {/* Manual numeric coordinate inputs */}
              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg border border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400">X:</span>
                  <input
                    type="number"
                    step={gridStep}
                    value={points[selectedPointIndex].x}
                    onChange={(e) => handlePointCoordChange('x', parseFloat(e.target.value))}
                    className="w-14 bg-transparent text-xs font-mono font-bold text-white focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400">m</span>
                </div>
                <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg border border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400">Y:</span>
                  <input
                    type="number"
                    step={gridStep}
                    value={points[selectedPointIndex].y}
                    onChange={(e) => handlePointCoordChange('y', parseFloat(e.target.value))}
                    className="w-14 bg-transparent text-xs font-mono font-bold text-white focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400">m</span>
                </div>
              </div>

              {/* Nudge arrow buttons */}
              <div className="flex items-center gap-0.5 bg-slate-800 p-0.5 rounded-lg border border-slate-700">
                <button
                  type="button"
                  onClick={() => handleNudgePoint(-gridStep, 0)}
                  className="p-1 hover:bg-slate-700 text-slate-200 rounded"
                  title="Sola Kaydır"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNudgePoint(0, -gridStep)}
                  className="p-1 hover:bg-slate-700 text-slate-200 rounded"
                  title="Yukarı Kaydır"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNudgePoint(0, gridStep)}
                  className="p-1 hover:bg-slate-700 text-slate-200 rounded"
                  title="Aşağı Kaydır"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNudgePoint(gridStep, 0)}
                  className="p-1 hover:bg-slate-700 text-slate-200 rounded"
                  title="Sağa Kaydır"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Delete Vertex Button */}
              <button
                type="button"
                onClick={() => handleDeletePoint(selectedPointIndex)}
                disabled={points.length <= 3}
                className="px-2.5 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ml-auto"
                title="Köşeyi Sil"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sil</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  </div>
);
};
