import React, { useState, useRef } from 'react';
import { Mic, MicOff, BookOpen, Globe, Sparkles, PhoneOff, GraduationCap, Monitor, ImagePlus, Download, Copy, Trash2, LogIn, LogOut, Shield, Users, CreditCard, Lock } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [loginName, setLoginName] = useState('');
  const [loginAadhaar, setLoginAadhaar] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [savedAdminPass, setSavedAdminPass] = useState('');
  const [membersList, setMembersList] = useState([]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showPayModal, setShowPayModal] = useState(false);
  const [utrInput, setUtrInput] = useState('');

  const [language, setLanguage] = useState('Bengali');
  const [studentClass, setStudentClass] = useState('Class 10');
  const [subject, setSubject] = useState('Mathematics');
  const [computerTopic, setComputerTopic] = useState('None');
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isTutorSpeaking, setIsTutorSpeaking] = useState(false);
  const [statusText, setStatusText] = useState('Please Login first to start your class');
  const [previewImg, setPreviewImg] = useState(null);
  const [micVolume, setMicVolume] = useState(0);
  const [mouthY, setMouthY] = useState(58);
  const [mouthX, setMouthX] = useState(50);
  const [whiteboard, setWhiteboard] = useState({
    title: 'Digital Whiteboard',
    content: 'Formulas, code, and key points will appear here while the tutor explains...'
  });

  const wsRef = useRef(null);
  const audioContextRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const processorRef = useRef(null);
  const nextPlayTimeRef = useRef(0);
  const activeSourcesRef = useRef([]);
  const fileInputRef = useRef(null);
  const isMutedRef = useRef(false);

  const RENDER_HOST = 'ai-personal-tutor-itx1' + '.onrender.com';
  const API_URL = 'https://' + RENDER_HOST;
  const handleStudentLogin = async (e) => {
    e.preventDefault();
    if (!loginName.trim() || loginAadhaar.trim().length !== 12) {
      setAuthError('সঠিক নাম এবং ১২ সংখ্যার আধার নম্বর দিন।');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch(API_URL + '/api/student-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: loginName, aadhaar: loginAadhaar })
      });
      const data = await res.json();
      setUser({
        name: data.name || loginName,
        aadhaar: loginAadhaar,
        role: 'student',
        isExpired: data.isExpired,
        expiryDate: data.expiryDate,
        planStatus: data.planStatus
      });
      setShowLoginModal(false);
      setStatusText(data.isExpired ? 'Your 1-month free trial has expired. Pay ₹199 to continue.' : `Welcome ${data.name || loginName}! (${data.planStatus})`);
    } catch (err) {
      setAuthError('সার্ভারের সাথে সংযোগ হচ্ছে না।');
    }
    setAuthLoading(false);
  };

  const handleRenewPayment = async (e) => {
    e.preventDefault();
    if (utrInput.trim().length < 10) {
      setAuthError('পেমেন্ট রসিদে থাকা সঠিক ১২ ডিজিটের UTR / Transaction ID দিন।');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch(API_URL + '/api/renew-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: user.name, aadhaar: user.aadhaar, utr: utrInput.trim() })
      });
      const data = await res.json();
      if (data.status === 'error') {
        setAuthError(data.message || 'ভুল বা ইতিপূর্বে ব্যবহৃত UTR নম্বর!');
      } else {
        setUser(prev => ({ ...prev, isExpired: false, expiryDate: data.expiryDate, planStatus: data.planStatus }));
        setShowPayModal(false);
        setUtrInput('');
        setStatusText('₹199 Payment Verified! 30 days access unlocked.');
      }
    } catch (err) {
      setAuthError('সার্ভারের সাথে সংযোগ হচ্ছে না।');
    }
    setAuthLoading(false);
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch(API_URL + '/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPassInput })
      });
      if (!res.ok) throw new Error('Wrong Password');
      setUser({ name: 'Admin (Lifetime Free)', aadhaar: 'ADMIN', role: 'admin', isExpired: false, planStatus: 'Lifetime Free' });
      setSavedAdminPass(adminPassInput);
      setShowAdminModal(false);
      setAdminPassInput('');
      setStatusText('Admin Mode Active - Lifetime Free Access');
    } catch (err) {
      setAuthError('ভুল পাসওয়ার্ড! সঠিক অ্যাডমিন পাসওয়ার্ড দিন।');
    }
    setAuthLoading(false);
  };

  const openMembersPanel = async () => {
    setShowMembersModal(true);
    try {
      const res = await fetch(API_URL + '/api/members?password=' + savedAdminPass);
      const data = await res.json();
      setMembersList(data.members || []);
    } catch (err) {
      setMembersList([]);
    }
  };

  const handleLogout = () => {
    if (isConnected) endClass();
    setUser(null);
    setSavedAdminPass('');
    setStatusText('Logged out. Please Login to start class.');
  };
  const stopTutorAudio = () => {
    activeSourcesRef.current.forEach(s => { try { s.stop(); } catch (e) {} });
    activeSourcesRef.current = [];
    if (audioContextRef.current) nextPlayTimeRef.current = audioContextRef.current.currentTime;
    setIsTutorSpeaking(false);
  };

  const playAudioChunk = (base64Audio) => {
    if (!audioContextRef.current) return;
    const ctx = audioContextRef.current;
    const bin = window.atob(base64Audio);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768.0;
    const buf = ctx.createBuffer(1, float32.length, 24000);
    buf.getChannelData(0).set(float32);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const start = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    src.start(start);
    nextPlayTimeRef.current = start + buf.duration;
    setIsTutorSpeaking(true);
    activeSourcesRef.current.push(src);
    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter(s => s !== src);
      if (activeSourcesRef.current.length === 0) setIsTutorSpeaking(false);
    };
  };

  const handleImageUpload = (ev) => {
    const file = ev.target.files[0];
    if (!file || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewImg(reader.result);
      wsRef.current.send(JSON.stringify({ type: 'image', data: reader.result.split(',')[1], mime_type: file.type || 'image/jpeg' }));
      setStatusText('Image sent! Tutor is reading...');
    };
    reader.readAsDataURL(file);
    ev.target.value = '';
  };

  const copyBoard = () => { navigator.clipboard.writeText(`${whiteboard.title}\n\n${whiteboard.content}`); setStatusText('Copied!'); };
  const downloadBoard = () => {
    const blob = new Blob([`${whiteboard.title}\n\n${whiteboard.content}`], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Tutor_Notes.txt';
    link.click();
  };
  const clearBoard = () => setWhiteboard({ title: 'Digital Whiteboard', content: '' });

  const startClass = async () => {
    if (!user) { setShowLoginModal(true); return; }
    if (user.isExpired) return;
    try {
      setIsMuted(false);
      isMutedRef.current = false;
      setStatusText('Connecting to Tutor...');
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioContextRef.current = new AudioCtx();
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }
      nextPlayTimeRef.current = audioContextRef.current.currentTime;

      const ws = new WebSocket('wss://' + RENDER_HOST + '/ws/tutor');
      wsRef.current = ws;
      const activeTopic = computerTopic !== 'None' ? `Computer (${computerTopic})` : subject;

      ws.onopen = async () => {
        ws.send(JSON.stringify({ language, studentClass, subject, computerTopic, isAdmin: user.role === 'admin' }));
        setIsConnected(true);
        setStatusText('Connected! Speak clearly into your microphone...');

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        mediaStreamRef.current = stream;

        const source = audioContextRef.current.createMediaStreamSource(stream);
        const processor = audioContextRef.current.createScriptProcessor(2048, 1, 1);
        processorRef.current = processor;

        const keepAliveGain = audioContextRef.current.createGain();
        keepAliveGain.gain.value = 0.0001;

        const inputSampleRate = audioContextRef.current.sampleRate;
        processor.onaudioprocess = (ev) => {
          if (isMutedRef.current || ws.readyState !== WebSocket.OPEN) {
            setMicVolume(0);
            return;
          }
          const inp = ev.inputBuffer.getChannelData(0);

          let sum = 0;
          for (let i = 0; i < inp.length; i++) sum += inp[i] * inp[i];
          const rms = Math.sqrt(sum / inp.length);
          const vol = Math.min(100, Math.round(rms * 400));
          setMicVolume(vol);

          if (rms < 0.015) {
            const silentBytes = new Uint8Array(Math.round(inp.length / (inputSampleRate / 16000)) * 2);
            let sBin = '';
            for (let i = 0; i < silentBytes.byteLength; i++) sBin += String.fromCharCode(0);
            ws.send(JSON.stringify({ type: 'audio', data: window.btoa(sBin) }));
            return;
          }

          const ratio = inputSampleRate / 16000;
          const newLength = Math.round(inp.length / ratio);
          const i16 = new Int16Array(newLength);
          for (let i = 0; i < newLength; i++) {
            const idx = Math.min(inp.length - 1, Math.round(i * ratio));
            const s = Math.max(-1, Math.min(1, inp[idx]));
            i16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
          }

          const b = new Uint8Array(i16.buffer);
          let bin = '';
          for (let i = 0; i < b.byteLength; i++) bin += String.fromCharCode(b[i]);
          ws.send(JSON.stringify({ type: 'audio', data: window.btoa(bin) }));
        };

        source.connect(processor);
        processor.connect(keepAliveGain);
        keepAliveGain.connect(audioContextRef.current.destination);

        ws.send(JSON.stringify({
          type: 'text',
          data: `Hello! Greet ${user.name} warmly in ${language}. Student level: ${studentClass}, topic: ${activeTopic}.`
        }));
      };

      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'audio') playAudioChunk(msg.data);
        else if (msg.type === 'interrupted') stopTutorAudio();
        else if (msg.type === 'whiteboard') {
          setWhiteboard(prev => ({
            title: msg.data.title || prev.title,
            content: msg.data.action === 'append' ? prev.content + '\n\n- ' + msg.data.content : msg.data.content
          }));
        } else if (msg.type === 'error') setStatusText('Error: ' + msg.message);
      };

      ws.onerror = () => setStatusText('Connection Error!');
      ws.onclose = () => endClass();
    } catch (err) {
      setStatusText('Mic Error: ' + err.message);
    }
  };

  const endClass = () => {
    stopTutorAudio();
    setMicVolume(0);
    if (processorRef.current) processorRef.current.disconnect();
    if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach(t => t.stop());
    if (wsRef.current) wsRef.current.close();
    setIsConnected(false);
    setStatusText('Class ended.');
  };
  const boxStyle = { display: 'flex', alignItems: 'center', gap: '6px', background: '#0f172a', padding: '6px 10px', borderRadius: '8px', border: '1px solid #334155', fontSize: '12px' };
  const selStyle = { background: '#0f172a', color: '#fff', border: 'none', outline: 'none', fontWeight: '600', cursor: 'pointer' };
  const boardBtn = { background: '#e2e8f0', color: '#1e293b', border: 'none', padding: '5px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' };
  const modalOverlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '16px' };
  const modalBox = { background: '#1e293b', padding: '24px', borderRadius: '16px', maxWidth: '420px', width: '100%', border: '1px solid #334155', color: '#fff' };

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', color: '#f8fafc', fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column' }}>
      <style>{`
        @keyframes pulseTalk { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.04); } }
        @keyframes lipMove { 0%, 100% { transform: translate(-50%, -50%) scaleY(0.2); } 50% { transform: translate(-50%, -50%) scaleY(1.1); } }
        .tutor-active { animation: pulseTalk 0.8s infinite ease-in-out; }
        .lip-speaking { animation: lipMove 0.22s infinite ease-in-out; opacity: 0.85 !important; }
      `}</style>

      <header style={{ padding: '12px 20px', background: '#1e293b', borderBottom: '1px solid #334155', display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 'bold', fontSize: '18px', color: '#38bdf8' }}>
          <Sparkles size={22} />
          <span>AI Personal Tutor</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <div style={boxStyle}>
            <Globe size={14} color="#38bdf8" />
            <select value={language} onChange={ev => setLanguage(ev.target.value)} disabled={isConnected} style={selStyle}>
              <option value="Bengali">Bengali</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Urdu">Urdu</option>
              <option value="Telugu">Telugu</option>
              <option value="Odia">Odia</option>
            </select>
          </div>

          <div style={boxStyle}>
            <GraduationCap size={14} color="#fbbf24" />
            <select value={studentClass} onChange={ev => setStudentClass(ev.target.value)} disabled={isConnected} style={selStyle}>
              {[...Array(12)].map((_, i) => <option key={i} value={`Class ${i + 1}`}>Class {i + 1}</option>)}
              <option value="Graduation">Graduation</option>
              <option value="Master's Degree">Master's Degree</option>
            </select>
          </div>

          <div style={boxStyle}>
            <BookOpen size={14} color="#a78bfa" />
            <select value={subject} onChange={ev => { setSubject(ev.target.value); setComputerTopic('None'); }} disabled={isConnected} style={selStyle}>
              <option value="Mathematics">Mathematics</option>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Biology">Biology</option>
              <option value="Geography">Geography</option>
              <option value="History">History</option>
              <option value="Abacus">Abacus</option>
              <option value="Bengali">Bengali</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Urdu">Urdu</option>
              <option value="Telugu">Telugu</option>
              <option value="Odia">Odia</option>
              <option value="All Science Subjects">Science (All)</option>
              <option value="All Arts Subjects">Arts (All)</option>
              <option value="All Commerce Subjects">Commerce (All)</option>
            </select>
          </div>

          <div style={boxStyle}>
            <Monitor size={14} color="#34d399" />
            <select value={computerTopic} onChange={ev => setComputerTopic(ev.target.value)} disabled={isConnected} style={selStyle}>
              <option value="None">Computer: None</option>
              <option value="Windows OS">Windows</option>
              <option value="MS Office (Word, Excel, PPT)">MS Office</option>
              <option value="Tally Prime">Tally Prime</option>
              <option value="C & C++">C / C++</option>
              <option value="Python">Python</option>
              <option value="Java">Java</option>
              <option value="HTML, CSS, JS">Web Dev</option>
              <option value="MySQL & Oracle Database">Databases (SQL)</option>
            </select>
          </div>

          {!user ? (
            <>
              <button onClick={() => { setAuthError(''); setShowLoginModal(true); }} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px' }}>
                <LogIn size={15} /><span>Login</span>
              </button>
              <button onClick={() => { setAuthError(''); setShowAdminModal(true); }} style={{ background: '#f59e0b', color: '#000', border: 'none', padding: '7px 14px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px' }}>
                <Shield size={15} /><span>Admin</span>
              </button>
            </>
          ) : (
            <>
              {user.role === 'admin' && (
                <button onClick={openMembersPanel} style={{ background: '#8b5cf6', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px' }}>
                  <Users size={15} /><span>Member</span>
                </button>
              )}
              <button onClick={handleLogout} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px' }}>
                <LogOut size={15} /><span>Logout</span>
              </button>
            </>
          )}
        </div>
      </header>

      <main style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px', padding: '20px', maxWidth: '1200px', width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
        <div style={{ background: '#1e293b', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: isTutorSpeaking ? '2px solid #38bdf8' : '1px solid #334155' }}>
          <div className={isTutorSpeaking ? 'tutor-active' : ''} style={{ position: 'relative', width: '190px', height: '190px', borderRadius: '50%', border: isTutorSpeaking ? '4px solid #38bdf8' : '3px solid #475569', overflow: 'hidden' }}>
            <img src="/mam.jpg" alt="AI Tutor" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div className={isTutorSpeaking ? 'lip-speaking' : ''} style={{ position: 'absolute', top: `${mouthY}%`, left: `${mouthX}%`, transform: 'translate(-50%, -50%) scaleY(0.1)', width: '26px', height: '14px', background: '#9f1239', borderRadius: '50%', opacity: 0, pointerEvents: 'none' }} />
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px', fontSize: '11px', color: '#94a3b8' }}>
            <span>Lip Y:</span><input type="range" min="30" max="80" value={mouthY} onChange={e => setMouthY(e.target.value)} style={{ width: '50px' }} />
            <span>X:</span><input type="range" min="30" max="70" value={mouthX} onChange={e => setMouthX(e.target.value)} style={{ width: '50px' }} />
          </div>
          <p style={{ marginTop: '12px', color: '#38bdf8', fontWeight: 'bold' }}>{user ? `${user.name} (${user.planStatus})` : 'Guest (Not Logged In)'}</p>
          <p style={{ fontSize: '13px', color: '#94a3b8', textAlign: 'center' }}>{statusText}</p>
          {isConnected && (
            <div style={{ width: '140px', height: '6px', background: '#0f172a', borderRadius: '4px', marginTop: '6px', overflow: 'hidden' }}>
              <div style={{ width: `${micVolume}%`, height: '100%', background: '#10b981', transition: 'width 0.1s' }} />
            </div>
          )}
          {previewImg && <img src={previewImg} alt="Uploaded" style={{ marginTop: '10px', maxHeight: '100px', borderRadius: '8px' }} />}
        </div>

        <div style={{ background: '#ffffff', color: '#0f172a', borderRadius: '16px', padding: '20px', border: '6px solid #475569', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px dashed #cbd5e1', paddingBottom: '10px', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', color: '#1e40af' }}>{whiteboard.title}</h2>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={copyBoard} style={boardBtn}><Copy size={14} /><span>Copy</span></button>
              <button onClick={downloadBoard} style={boardBtn}><Download size={14} /><span>Save</span></button>
              <button onClick={clearBoard} style={boardBtn}><Trash2 size={14} /><span>Clear</span></button>
            </div>
          </div>
          <div style={{ flex: 1, fontSize: '16px', lineHeight: '1.6', whiteSpace: 'pre-wrap', overflowY: 'auto' }}>{whiteboard.content}</div>
        </div>
      </main>

      <footer style={{ padding: '16px', background: '#1e293b', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '12px' }}>
        <input type="file" accept="image/*" capture="environment" ref={fileInputRef} onChange={handleImageUpload} style={{ display: 'none' }} />
        {!user ? (
          <button onClick={() => setShowLoginModal(true)} style={{ background: '#f59e0b', color: '#000', border: 'none', padding: '14px 28px', borderRadius: '999px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Lock size={20} /><span>Login to Start Class (1 Month Free)</span>
          </button>
        ) : user.isExpired ? (
          <button onClick={() => { setAuthError(''); setShowPayModal(true); }} style={{ background: '#ec4899', color: '#fff', border: 'none', padding: '14px 28px', borderRadius: '999px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CreditCard size={20} /><span>Free Trial Expired - Pay ₹199 / Month</span>
          </button>
        ) : !isConnected ? (
          <button onClick={startClass} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '14px 28px', borderRadius: '999px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Mic size={20} /><span>Start Live Class</span>
          </button>
        ) : (
          <>
            <button onClick={() => { const next = !isMuted; setIsMuted(next); isMutedRef.current = next; }} style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '999px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {isMuted ? <MicOff size={18} /> : <Mic size={18} />}<span>{isMuted ? 'Muted' : 'Mic On'}</span>
            </button>
            <button onClick={() => fileInputRef.current.click()} style={{ background: '#8b5cf6', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '999px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ImagePlus size={18} /><span>Show Book / Photo</span>
            </button>
            <button onClick={endClass} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '999px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <PhoneOff size={18} /><span>End Class</span>
            </button>
          </>
        )}
      </footer>

      {showLoginModal && (
        <div style={modalOverlay}>
          <form onSubmit={handleStudentLogin} style={modalBox}>
            <h3 style={{ marginTop: 0, color: '#38bdf8' }}>Student Login (1 Month Free)</h3>
            <input type="text" placeholder="Full Name" value={loginName} onChange={e => setLoginName(e.target.value)} required style={{ width: '100%', padding: '10px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #475569', background: '#0f172a', color: '#fff', boxSizing: 'border-box' }} />
            <input type="text" maxLength="12" placeholder="12-Digit Aadhaar Number" value={loginAadhaar} onChange={e => setLoginAadhaar(e.target.value.replace(/\D/g, ''))} required style={{ width: '100%', padding: '10px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #475569', background: '#0f172a', color: '#fff', boxSizing: 'border-box' }} />
            {authError && <p style={{ color: '#f87171', fontSize: '13px' }}>{authError}</p>}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowLoginModal(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#475569', color: '#fff', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={authLoading} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#10b981', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>{authLoading ? 'Checking...' : 'Login'}</button>
            </div>
          </form>
        </div>
      )}

      {showAdminModal && (
        <div style={modalOverlay}>
          <form onSubmit={handleAdminLogin} style={modalBox}>
            <h3 style={{ marginTop: 0, color: '#fbbf24' }}>Admin Access</h3>
            <input type="password" placeholder="Enter Admin Password" value={adminPassInput} onChange={e => setAdminPassInput(e.target.value)} required style={{ width: '100%', padding: '10px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #475569', background: '#0f172a', color: '#fff', boxSizing: 'border-box' }} />
            {authError && <p style={{ color: '#f87171', fontSize: '13px' }}>{authError}</p>}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowAdminModal(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#475569', color: '#fff', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={authLoading} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#f59e0b', color: '#000', fontWeight: 'bold', cursor: 'pointer' }}>Unlock Admin</button>
            </div>
          </form>
        </div>
      )}
      {showPayModal && (
        <div style={modalOverlay}>
          <form onSubmit={handleRenewPayment} style={{ ...modalBox, textAlign: 'center' }}>
            <h3 style={{ marginTop: 0, color: '#f472b6' }}>Pay ₹199 for 1 Month Access</h3>
            <p style={{ fontSize: '13px', color: '#cbd5e1', margin: '4px 0 12px' }}>
              Payee: <b>Jagadish Mondal</b><br />
              UPI ID: <b style={{ color: '#38bdf8' }}>9153674184@upi</b>
            </p>
            <div style={{ background: '#fff', padding: '12px', borderRadius: '12px', display: 'inline-block', marginBottom: '12px' }}>
              <img
                src={'https://' + 'https://qrserver.com' + encodeURIComponent('upi://pay?pa=9153674184@upi&pn=Jagadish%20Mondal&am=199&cu=INR')}
                alt="UPI QR Code"
                style={{ width: '180px', height: '180px', display: 'block' }}
              />
            </div>
            <div style={{ marginBottom: '12px' }}>
              <a
                href="upi://pay?pa=9153674184@upi&pn=Jagadish%20Mondal&am=199&cu=INR"
                style={{ display: 'inline-block', background: '#3b82f6', color: '#fff', padding: '8px 16px', borderRadius: '8px', textDecoration: 'none', fontSize: '13px', fontWeight: 'bold' }}
              >
                Open UPI App on Mobile (₹199)
              </a>
            </div>
            <input
              type="text"
              placeholder="Enter 12-Digit UTR / Transaction ID"
              value={utrInput}
              onChange={e => setUtrInput(e.target.value)}
              required
              style={{ width: '100%', padding: '10px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #475569', background: '#0f172a', color: '#fff', boxSizing: 'border-box', textAlign: 'center' }}
            />
            {authError && <p style={{ color: '#f87171', fontSize: '13px', margin: '4px 0 10px' }}>{authError}</p>}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button type="button" onClick={() => setShowPayModal(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#475569', color: '#fff', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={authLoading} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#10b981', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>
                {authLoading ? 'Verifying...' : 'Verify UTR & Unlock'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showMembersModal && (
        <div style={modalOverlay}>
          <div style={{ ...modalBox, maxWidth: '850px', maxHeight: '80vh', overflowY: 'auto', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: '#a78bfa' }}>All Registered Students</h3>
              <button onClick={() => setShowMembersModal(false)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer' }}>Close</button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #475569', color: '#38bdf8' }}>
                  <th style={{ padding: '8px' }}>Name</th>
                  <th style={{ padding: '8px' }}>Aadhaar</th>
                  <th style={{ padding: '8px' }}>Join Date</th>
                  <th style={{ padding: '8px' }}>Expiry Date</th>
                  <th style={{ padding: '8px' }}>Status</th>
                  <th style={{ padding: '8px' }}>Paid (₹)</th>
                  <th style={{ padding: '8px' }}>Last UTR</th>
                </tr>
              </thead>
              <tbody>
                {membersList.map((m, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #334155' }}>
                    <td style={{ padding: '8px' }}>{m.name}</td>
                    <td style={{ padding: '8px' }}>{m.aadhaar}</td>
                    <td style={{ padding: '8px' }}>{m.joinDate ? new Date(m.joinDate).toLocaleDateString() : '-'}</td>
                    <td style={{ padding: '8px' }}>{m.expiryDate ? new Date(m.expiryDate).toLocaleDateString() : '-'}</td>
                    <td style={{ padding: '8px' }}>{m.status}</td>
                    <td style={{ padding: '8px' }}>₹{m.amountPaid || 0}</td>
                    <td style={{ padding: '8px' }}>{m.lastUtr || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
