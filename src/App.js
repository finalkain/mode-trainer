import { useState, useEffect, useRef, useCallback } from "react";

// ── Audio Engine ──────────────────────────────────────────────
function noteToFreq(noteIdx, octave = 4) {
  const semitones = noteIdx - 9 + (octave - 4) * 12;
  return 440 * Math.pow(2, semitones / 12);
}

function useAudio() {
  const ctxRef = useRef(null);

  const getCtx = useCallback(() => {
    if (!ctxRef.current || ctxRef.current.state === 'closed') {
      ctxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (ctxRef.current.state === 'suspended') ctxRef.current.resume();
    return ctxRef.current;
  }, []);

  const playNote = useCallback((noteIdx, octave = 4, duration = 0.55, startOffset = 0) => {
    const ctx = getCtx();
    const t = ctx.currentTime + startOffset;
    const freq = noteToFreq(noteIdx, octave);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const g2 = ctx.createGain();
    osc1.type = 'triangle'; osc1.frequency.value = freq;
    osc2.type = 'sine';     osc2.frequency.value = freq * 2;
    g2.gain.value = 0.12;
    osc2.connect(g2); g2.connect(gain);
    osc1.connect(gain); gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc1.start(t); osc1.stop(t + duration);
    osc2.start(t); osc2.stop(t + duration);
  }, [getCtx]);

  // 스케일 올라갔다 내려오기. onStep(displayIdx) 콜백으로 현재 음 인덱스 전달
  const playScale = useCallback((noteIndices, bpm = 100, onStep, onDone) => {
    const interval = 60 / bpm;
    const root = noteIndices[0];

    // 같은 옥타브 안에서 루트보다 낮은 음은 oct+1로 올림
    const toOct = (n) => n < root ? 5 : 4;

    const up   = noteIndices.map((n, i) => ({ n, oct: toOct(n), di: i }));
    const top  = [{ n: root, oct: 5, di: 0 }]; // 맨 위 루트는 옥타브 위
    const down = [...noteIndices].reverse().map((n, i) => ({ n, oct: toOct(n), di: noteIndices.length - 1 - i }));
    const seq  = [...up, ...top, ...down];
    const timers = [];
    seq.forEach(({ n, oct, di }, i) => {
      playNote(n, oct, interval * 0.88, i * interval);
      if (onStep) {
        const tid = setTimeout(() => onStep(di), i * interval * 1000);
        timers.push(tid);
      }
    });
    if (onDone) {
      const tid = setTimeout(onDone, seq.length * interval * 1000 + 100);
      timers.push(tid);
    }
    return () => timers.forEach(clearTimeout);
  }, [playNote]);

  return { playNote, playScale };
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_KR = ['도', '도#', '레', '레#', '미', '파', '파#', '솔', '솔#', '라', '라#', '시'];

// 각 모드의 반음 간격 패턴
const MODE_INTERVALS = {
  'Ionian':     [2,2,1,2,2,2,1],
  'Dorian':     [2,1,2,2,2,1,2],
  'Phrygian':   [1,2,2,2,1,2,2],
  'Lydian':     [2,2,2,1,2,2,1],
  'Mixolydian': [2,2,1,2,2,1,2],
  'Aeolian':    [2,1,2,2,1,2,2],
  'Locrian':    [1,2,2,1,2,2,2],
};

const MODE_KR = {
  'Ionian':     '이오니안',
  'Dorian':     '도리안',
  'Phrygian':   '프리지안',
  'Lydian':     '리디안',
  'Mixolydian': '믹솔리디안',
  'Aeolian':    '에올리안',
  'Locrian':    '로크리안',
};

const MODE_CHORD_TYPE = {
  'Ionian':     'maj7',
  'Dorian':     '-7',
  'Phrygian':   '-7',
  'Lydian':     'maj7#11',
  'Mixolydian': '7',
  'Aeolian':    '-7',
  'Locrian':    'ø7',
};

const MODE_COLOR = {
  'Ionian':     '#f0c93a',
  'Dorian':     '#4fc3f7',
  'Phrygian':   '#ef5350',
  'Lydian':     '#ab47bc',
  'Mixolydian': '#ff9800',
  'Aeolian':    '#42a5f5',
  'Locrian':    '#78909c',
};

const MODE_DESC = {
  'Ionian':     '밝고 안정적 — 메이저 스케일 그 자체',
  'Dorian':     '마이너지만 6도가 장음 → 재즈/펑크',
  'Phrygian':   'b2가 특징 → 스페인/플라멩코/메탈',
  'Lydian':     '#4가 특징 → 몽환적, 떠있는 느낌',
  'Mixolydian': '메이저인데 b7 → 록/블루스/도미넌트',
  'Aeolian':    '순수 내추럴 마이너 → 어둡고 감정적',
  'Locrian':    'b2, b5 → 불안정, 하프-디미',
};

const MODE_DEGREE = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function getScaleNotes(rootIdx, intervals) {
  const notes = [rootIdx];
  let current = rootIdx;
  for (let i = 0; i < 6; i++) {
    current = (current + intervals[i]) % 12;
    notes.push(current);
  }
  return notes;
}

function getMajorScaleNotes(rootIdx) {
  return getScaleNotes(rootIdx, MODE_INTERVALS['Ionian']);
}

// 부모 키 찾기 (코드 루트 + 모드 타입으로)
function findParentKey(rootIdx, mode) {
  const modeOrder = ['Ionian','Dorian','Phrygian','Lydian','Mixolydian','Aeolian','Locrian'];
  const degreeIdx = modeOrder.indexOf(mode);
  const intervals = MODE_INTERVALS['Ionian'];
  // 루트에서 degreeIdx 도수만큼 역방향으로 이동
  let parentIdx = rootIdx;
  for (let i = 0; i < degreeIdx; i++) {
    parentIdx = (parentIdx - intervals[i] + 12) % 12;
  }
  return parentIdx;
}

function Piano({ highlightedNotes, rootNote }) {
  const whiteKeys = [0,2,4,5,7,9,11]; // C D E F G A B
  const blackKeys = [1,3,null,6,8,10,null]; // C# D# - F# G# A# -

  return (
    <div style={{ position: 'relative', display: 'flex', height: 80, userSelect: 'none' }}>
      {/* White keys */}
      {whiteKeys.map((noteIdx, i) => {
        const isHighlighted = highlightedNotes.includes(noteIdx);
        const isRoot = noteIdx === rootNote;
        return (
          <div key={i} style={{
            width: 34, height: 80, border: '1.5px solid #333',
            borderRadius: '0 0 5px 5px',
            background: isRoot ? '#f0c93a' : isHighlighted ? '#4fc3f7' : '#f8f4ec',
            display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
            paddingBottom: 5, fontSize: 10, fontWeight: isHighlighted ? 700 : 400,
            color: '#222', position: 'relative', zIndex: 1,
            boxShadow: isHighlighted ? 'inset 0 -3px 0 rgba(0,0,0,0.2)' : 'none',
            transition: 'background 0.3s',
          }}>
            {isHighlighted ? NOTES[noteIdx] : ''}
          </div>
        );
      })}
      {/* Black keys overlay */}
      <div style={{ position: 'absolute', top: 0, left: 0, display: 'flex', pointerEvents: 'none' }}>
        {[0,1,2,3,4,5,6].map((i) => {
          const noteIdx = blackKeys[i];
          if (noteIdx === null) {
            return <div key={i} style={{ width: i < 2 ? 57 : (i === 2 ? 34 : i < 5 ? 57 : 57), height: 0 }} />;
          }
          const offset = [23, 57, null, 125, 159, 193, null];
          const isHighlighted = highlightedNotes.includes(noteIdx);
          const isRoot = noteIdx === rootNote;
          return (
            <div key={i} style={{
              position: 'absolute', left: offset[i], top: 0,
              width: 22, height: 50, zIndex: 2,
              background: isRoot ? '#e6b800' : isHighlighted ? '#0288d1' : '#1a1a1a',
              borderRadius: '0 0 4px 4px',
              border: isHighlighted ? '1.5px solid #0288d1' : '1.5px solid #000',
              display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
              paddingBottom: 4, fontSize: 9, color: '#fff', fontWeight: 700,
              transition: 'background 0.3s',
            }}>
              {isHighlighted ? NOTES[noteIdx] : ''}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 퀴즈 모드: 코드를 보고 모드 맞추기
function QuizMode() {
  const [question, setQuestion] = useState(null);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [showAnswer, setShowAnswer] = useState(false);

  const generateQuestion = () => {
    const rootIdx = Math.floor(Math.random() * 12);
    const modes = Object.keys(MODE_INTERVALS);
    const correctMode = modes[Math.floor(Math.random() * modes.length)];
    const parentIdx = findParentKey(rootIdx, correctMode);
    // 보기 4개 생성 (정답 포함)
    const wrongModes = modes.filter(m => m !== correctMode);
    const shuffled = wrongModes.sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [...shuffled, correctMode].sort(() => Math.random() - 0.5);
    setQuestion({ rootIdx, correctMode, parentIdx, options });
    setSelected(null);
    setShowAnswer(false);
  };

  useEffect(() => { generateQuestion(); }, []);

  const handleSelect = (mode) => {
    if (selected) return;
    setSelected(mode);
    setShowAnswer(true);
    setScore(s => ({
      correct: s.correct + (mode === question.correctMode ? 1 : 0),
      total: s.total + 1,
    }));
  };

  if (!question) return null;

  const chordName = NOTES[question.rootIdx] + MODE_CHORD_TYPE[question.correctMode];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ fontSize: 13, color: '#888' }}>
          정답률: <b style={{ color: '#f0c93a' }}>{score.total ? Math.round(score.correct/score.total*100) : 0}%</b> ({score.correct}/{score.total})
        </span>
        <button onClick={() => setScore({ correct: 0, total: 0 })}
          style={{ fontSize: 11, background: 'none', border: '1px solid #555', color: '#888', padding: '3px 10px', borderRadius: 4, cursor: 'pointer' }}>
          초기화
        </button>
      </div>

      <div style={{
        background: '#111', border: '1px solid #333', borderRadius: 12,
        padding: '28px 20px', textAlign: 'center', marginBottom: 20,
      }}>
        <div style={{ fontSize: 13, color: '#888', marginBottom: 8 }}>이 코드에 어울리는 모드는?</div>
        <div style={{ fontSize: 52, fontWeight: 900, color: '#fff', letterSpacing: -1 }}>{chordName}</div>
        <div style={{ fontSize: 13, color: '#555', marginTop: 6 }}>{NOTES[question.rootIdx]} root</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
        {question.options.map((mode) => {
          let bg = '#1a1a1a', border = '#333', color = '#ccc';
          if (showAnswer) {
            if (mode === question.correctMode) { bg = '#0d2d0d'; border = '#4caf50'; color = '#4caf50'; }
            else if (mode === selected) { bg = '#2d0d0d'; border = '#ef5350'; color = '#ef5350'; }
            else { color = '#444'; }
          } else if (selected === mode) {
            bg = '#1e1e2e'; border = '#4fc3f7';
          }
          return (
            <button key={mode} onClick={() => handleSelect(mode)}
              style={{
                padding: '14px 10px', borderRadius: 8, border: `2px solid ${border}`,
                background: bg, color, fontSize: 15, fontWeight: 700, cursor: 'pointer',
                transition: 'all 0.2s',
              }}>
              {MODE_KR[mode]}
              <div style={{ fontSize: 10, fontWeight: 400, opacity: 0.7, marginTop: 2 }}>{mode}</div>
            </button>
          );
        })}
      </div>

      {showAnswer && (
        <div style={{
          background: '#0d1a0d', border: '1px solid #2d4a2d', borderRadius: 10,
          padding: '14px 16px', marginBottom: 16, fontSize: 13, color: '#a5d6a7',
        }}>
          <b style={{ color: '#4caf50' }}>부모 키: {NOTES[question.parentIdx]} 메이저</b>
          <br />
          <span style={{ color: '#888' }}>{NOTES[question.rootIdx]} {MODE_KR[question.correctMode]} = {NOTES[question.parentIdx]} 메이저 스케일의 {MODE_DEGREE[Object.keys(MODE_INTERVALS).indexOf(question.correctMode)]}도</span>
          <br />
          <span style={{ color: '#666', fontSize: 11 }}>{MODE_DESC[question.correctMode]}</span>
        </div>
      )}

      <button onClick={generateQuestion}
        style={{
          width: '100%', padding: '13px', background: '#1a1a2e',
          border: '2px solid #4fc3f7', borderRadius: 8, color: '#4fc3f7',
          fontSize: 15, fontWeight: 700, cursor: 'pointer',
        }}>
        다음 문제 →
      </button>
    </div>
  );
}

// 도수 이름
const DEGREE_NAMES = ['1 (Root)', '♭2', '2', '♭3', '3', '4', '♯4/♭5', '5', '♭6', '6', '♭7', '7'];
const SCALE_DEGREE_LABELS = ['1', '2', '3', '4', '5', '6', '7'];

// 각 모드의 도수 표기 (1,2,b3,... 식)
const MODE_DEGREE_LABELS = {
  'Ionian':     ['1','2','3','4','5','6','7'],
  'Dorian':     ['1','2','♭3','4','5','6','♭7'],
  'Phrygian':   ['1','♭2','♭3','4','5','♭6','♭7'],
  'Lydian':     ['1','2','3','♯4','5','6','7'],
  'Mixolydian': ['1','2','3','4','5','6','♭7'],
  'Aeolian':    ['1','2','♭3','4','5','♭6','♭7'],
  'Locrian':    ['1','♭2','♭3','4','♭5','♭6','♭7'],
};

// 특징음 인덱스 (메이저 이오니안과 다른 도수)
const MODE_CHARACTERISTIC = {
  'Ionian':     [],
  'Dorian':     [2, 6],       // b3, b7 (6도는 장음이 특징)
  'Phrygian':   [1, 2, 5, 6],
  'Lydian':     [3],          // #4
  'Mixolydian': [6],          // b7
  'Aeolian':    [2, 5, 6],
  'Locrian':    [1, 2, 4, 5, 6],
};

const MODE_CHARACTERISTIC_NOTE = {
  'Ionian':     '모든 도수 자연음 — 기준 스케일',
  'Dorian':     '♭3, ♭7이지만 장6도(6)가 밝은 색깔',
  'Phrygian':   '♭2가 핵심 특징음 — 스페인 느낌',
  'Lydian':     '♯4가 핵심 특징음 — 떠있는 느낌',
  'Mixolydian': '♭7이 핵심 — 도미넌트 느낌',
  'Aeolian':    '♭3, ♭6, ♭7 — 순수 마이너',
  'Locrian':    '♭2, ♭5 — 불안정, 해결 대기',
};

// 상세 패널 컴포넌트
function ModeDetailPanel({ mode, modeRootIdx, modeNotes, chordName, degreeIdx, color, playNote, playScale }) {
  const degLabels = MODE_DEGREE_LABELS[mode];
  const charIdxs = MODE_CHARACTERISTIC[mode];
  const [playing, setPlaying] = useState(false);
  const [activeStep, setActiveStep] = useState(null);
  const cancelRef = useRef(null);

  const handlePlayScale = () => {
    if (playing) {
      if (cancelRef.current) cancelRef.current();
      setPlaying(false); setActiveStep(null); return;
    }
    setPlaying(true);
    cancelRef.current = playScale(
      modeNotes, 92,
      (di) => setActiveStep(di),
      () => { setPlaying(false); setActiveStep(null); }
    );
  };

  const handleTapNote = (noteIdx) => {
    const root = modeNotes[0];
    const oct = noteIdx < root ? 5 : 4;
    playNote(noteIdx, oct, 0.7, 0);
  };

  return (
    <div style={{
      background: '#0d0d1a', border: `2px solid ${color}`,
      borderRadius: '0 0 12px 12px', padding: '16px', marginTop: 0,
      animation: 'fadeIn 0.2s ease',
    }}>
      <style>{`@keyframes fadeIn { from { opacity:0; transform:translateY(-6px) } to { opacity:1; transform:translateY(0) } }`}</style>

      {/* 재생 버튼 */}
      <button
        onClick={handlePlayScale}
        style={{
          width: '100%', padding: '11px', borderRadius: 8, marginBottom: 14,
          background: playing ? `${color}22` : `${color}18`,
          border: `2px solid ${color}`,
          color, fontSize: 14, fontWeight: 800, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          transition: 'all 0.2s',
        }}>
        {playing ? '⏹ 정지' : '▶ 스케일 재생 (올라갔다 내려오기)'}
      </button>

      {/* 도수 그리드 — 탭으로 단음 재생 */}
      <div style={{ fontSize: 11, color: '#888', marginBottom: 8, fontWeight: 600 }}>
        음 탭 → 단음 재생
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5, marginBottom: 14 }}>
        {modeNotes.map((noteIdx, i) => {
          const isChar = charIdxs.includes(i);
          const isRoot = i === 0;
          const isActive = activeStep === i;
          return (
            <div key={i} style={{ textAlign: 'center' }}
              onClick={() => handleTapNote(noteIdx, i)}>
              <div style={{
                background: isActive ? color : isRoot ? color : isChar ? `${color}44` : '#1a1a2e',
                border: isActive ? `2px solid #fff` : isChar ? `1.5px solid ${color}` : isRoot ? 'none' : '1px solid #333',
                borderRadius: 8, padding: '9px 4px',
                color: isActive ? '#000' : isRoot ? '#000' : isChar ? color : '#ccc',
                fontWeight: isRoot || isChar ? 800 : 500,
                fontSize: 14, cursor: 'pointer',
                transform: isActive ? 'scale(1.12)' : 'scale(1)',
                transition: 'all 0.1s',
                userSelect: 'none',
              }}>
                {NOTES[noteIdx]}
              </div>
              <div style={{
                fontSize: 10, marginTop: 4,
                color: isRoot ? color : isChar ? color : '#555',
                fontWeight: isChar ? 700 : 400,
              }}>
                {degLabels[i]}
              </div>
            </div>
          );
        })}
      </div>

      {/* 특징음 설명 */}
      <div style={{
        background: '#111', borderRadius: 8, padding: '10px 12px',
        fontSize: 12, color: '#aaa', lineHeight: 1.7, marginBottom: 12,
      }}>
        <span style={{ color, fontWeight: 700 }}>특징: </span>
        {MODE_CHARACTERISTIC_NOTE[mode]}
      </div>

      {/* 코드 톤 vs 텐션 */}
      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ flex: 1, background: '#111', borderRadius: 8, padding: '10px' }}>
          <div style={{ fontSize: 10, color: '#888', marginBottom: 6, fontWeight: 700 }}>코드 톤</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {[0, 2, 4, 6].map(i => modeNotes[i] !== undefined && (
              <span key={i}
                onClick={() => handleTapNote(modeNotes[i], i)}
                style={{
                  background: color, color: '#000', borderRadius: 4,
                  padding: '3px 9px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                  userSelect: 'none',
                }}>
                {NOTES[modeNotes[i]]}
                <span style={{ fontSize: 9, opacity: 0.7, marginLeft: 2 }}>({degLabels[i]})</span>
              </span>
            ))}
          </div>
        </div>
        <div style={{ flex: 1, background: '#111', borderRadius: 8, padding: '10px' }}>
          <div style={{ fontSize: 10, color: '#888', marginBottom: 6, fontWeight: 700 }}>텐션</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {[1, 3, 5].map(i => modeNotes[i] !== undefined && (
              <span key={i}
                onClick={() => handleTapNote(modeNotes[i], i)}
                style={{
                  background: '#1e1e1e', color: '#aaa', borderRadius: 4,
                  border: '1px solid #333', padding: '3px 9px', fontSize: 12, fontWeight: 600,
                  cursor: 'pointer', userSelect: 'none',
                }}>
                {NOTES[modeNotes[i]]}
                <span style={{ fontSize: 9, opacity: 0.7, marginLeft: 2 }}>({degLabels[i]})</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// 참조 테이블 모드
function ReferenceMode() {
  const [selectedRoot, setSelectedRoot] = useState(5); // F
  const [hoveredMode, setHoveredMode] = useState(null);
  const [selectedMode, setSelectedMode] = useState(null);
  const { playNote, playScale } = useAudio();

  const parentScaleNotes = getMajorScaleNotes(selectedRoot);
  const modes = Object.keys(MODE_INTERVALS);

  const activeMode = selectedMode || hoveredMode;

  const getActiveModeNotes = () => {
    if (!activeMode) return parentScaleNotes;
    const idx = modes.indexOf(activeMode);
    return getScaleNotes(parentScaleNotes[idx], MODE_INTERVALS[activeMode]);
  };
  const getActiveModeRoot = () => {
    if (!activeMode) return selectedRoot;
    return parentScaleNotes[modes.indexOf(activeMode)];
  };

  const handleModeClick = (mode) => {
    setSelectedMode(prev => prev === mode ? null : mode);
  };

  return (
    <div>
      {/* 키 선택 */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: '#888', marginBottom: 8 }}>부모 키 선택 (메이저 스케일)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {NOTES.map((note, i) => (
            <button key={i} onClick={() => { setSelectedRoot(i); setSelectedMode(null); }}
              style={{
                padding: '5px 11px', borderRadius: 6, fontSize: 13, fontWeight: 700,
                background: selectedRoot === i ? '#f0c93a' : '#1a1a1a',
                border: selectedRoot === i ? '2px solid #f0c93a' : '2px solid #333',
                color: selectedRoot === i ? '#000' : '#888',
                cursor: 'pointer',
              }}>
              {note}
            </button>
          ))}
        </div>
      </div>

      {/* 피아노 */}
      <div style={{ marginBottom: 20, overflowX: 'auto' }}>
        <div style={{ fontSize: 11, color: '#888', marginBottom: 6 }}>
          {activeMode
            ? <><span style={{ color: MODE_COLOR[activeMode] }}>{NOTES[getActiveModeRoot()]} {MODE_KR[activeMode]}</span> 구성음</>
            : <>{NOTES[selectedRoot]} 메이저 스케일 구성음</>
          }
          <span style={{ marginLeft: 8, color: '#f0c93a' }}>
            {getActiveModeNotes().map(i => NOTES[i]).join(' · ')}
          </span>
        </div>
        <Piano highlightedNotes={getActiveModeNotes()} rootNote={getActiveModeRoot()} />
      </div>

      {/* 모드 테이블 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {modes.map((mode, degreeIdx) => {
          const modeRootIdx = parentScaleNotes[degreeIdx];
          const modeNotes = getScaleNotes(modeRootIdx, MODE_INTERVALS[mode]);
          const chordName = NOTES[modeRootIdx] + MODE_CHORD_TYPE[mode];
          const isSelected = selectedMode === mode;

          const toggle = (e) => {
            e.preventDefault();
            e.stopPropagation();
            setSelectedMode(prev => prev === mode ? null : mode);
          };

          return (
            <div key={mode} style={{ borderRadius: 10, overflow: 'visible' }}>
              {/* 탭 버튼 */}
              <div
                onTouchEnd={toggle}
                onClick={toggle}
                style={{
                  background: isSelected ? '#131328' : '#111',
                  border: `1.5px solid ${isSelected ? MODE_COLOR[mode] : '#333'}`,
                  borderRadius: isSelected ? '10px 10px 0 0' : 10,
                  padding: '14px',
                  cursor: 'pointer',
                  touchAction: 'manipulation',
                  WebkitTapHighlightColor: 'transparent',
                  userSelect: 'none',
                  pointerEvents: 'auto',
                }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, pointerEvents: 'none' }}>
                  <span style={{
                    background: MODE_COLOR[mode], color: '#000', borderRadius: 4,
                    padding: '2px 8px', fontSize: 11, fontWeight: 700,
                  }}>
                    {MODE_DEGREE[degreeIdx]}
                  </span>
                  <span style={{ fontSize: 18, fontWeight: 900, color: '#fff' }}>{chordName}</span>
                  <span style={{ fontSize: 13, color: MODE_COLOR[mode] }}>{MODE_KR[mode]}</span>
                  <span style={{ fontSize: 12, color: '#666', marginLeft: 'auto' }}>
                    {isSelected ? '▲' : '▼'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#666', marginBottom: 8, pointerEvents: 'none' }}>{MODE_DESC[mode]}</div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', pointerEvents: 'none' }}>
                  {modeNotes.map((noteIdx, i) => (
                    <span key={i} style={{
                      padding: '3px 9px', borderRadius: 4, fontSize: 12, fontWeight: 700,
                      background: i === 0 ? MODE_COLOR[mode] : '#1e1e1e',
                      color: i === 0 ? '#000' : '#aaa',
                      border: i === 0 ? 'none' : '1px solid #333',
                    }}>
                      {NOTES[noteIdx]}
                    </span>
                  ))}
                </div>
              </div>

              {/* 상세 패널 */}
              {isSelected && (
                <ModeDetailPanel
                  mode={mode}
                  modeRootIdx={modeRootIdx}
                  modeNotes={modeNotes}
                  chordName={chordName}
                  degreeIdx={degreeIdx}
                  color={MODE_COLOR[mode]}
                  playNote={playNote}
                  playScale={playScale}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState('reference');

  return (
    <div style={{
      background: '#0a0a0a', minHeight: '100vh', color: '#fff',
      fontFamily: "'Noto Sans KR', 'Apple SD Gothic Neo', sans-serif",
      maxWidth: 520, margin: '0 auto', padding: '20px 16px',
    }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: '#f0c93a', letterSpacing: 3, textTransform: 'uppercase', marginBottom: 4 }}>
          Jazz Mode Trainer
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 900, margin: 0, letterSpacing: -0.5 }}>
          코드 → 스케일 트레이너
        </h1>
        <p style={{ fontSize: 13, color: '#666', marginTop: 6, marginBottom: 0 }}>
          부모 키 하나면 7개 모드가 따라온다
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderRadius: 8, overflow: 'hidden', border: '1px solid #333' }}>
        {[
          { key: 'reference', label: '📖 참조 테이블' },
          { key: 'quiz', label: '🎯 퀴즈 모드' },
        ].map(({ key, label }) => (
          <button key={key} onClick={() => setTab(key)}
            style={{
              flex: 1, padding: '11px', border: 'none', cursor: 'pointer',
              background: tab === key ? '#f0c93a' : '#111',
              color: tab === key ? '#000' : '#888',
              fontWeight: tab === key ? 800 : 400, fontSize: 13,
              transition: 'all 0.2s',
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === 'reference' ? <ReferenceMode /> : <QuizMode />}

      {/* 공식 박스 */}
      <div style={{
        marginTop: 28, background: '#0d1a2d', border: '1px solid #1e3a5f',
        borderRadius: 10, padding: '14px 16px',
      }}>
        <div style={{ fontSize: 11, color: '#4fc3f7', fontWeight: 700, marginBottom: 8 }}>💡 핵심 공식</div>
        <div style={{ fontSize: 13, color: '#a0c4e8', lineHeight: 1.8 }}>
          G-7 코드가 나왔다 →<br />
          <span style={{ color: '#fff', fontWeight: 700 }}>G가 F 메이저의 II도</span><br />
          → F 메이저 스케일 (F G A B♭ C D E) 사용<br />
          → 이게 G 도리안
        </div>
      </div>
    </div>
  );
}
