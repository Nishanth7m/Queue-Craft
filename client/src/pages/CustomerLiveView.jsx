import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import { useSocket } from '../context/SocketContext';
import { 
  Bell, BellOff, LogOut, CheckCircle, Flame, Clock, Heart, AlertOctagon, RefreshCw
} from 'lucide-react';

export default function CustomerLiveView() {
  const { sessionToken } = useParams();
  const navigate = useNavigate();
  const socket = useSocket();

  const [entry, setEntry] = useState(null);
  const [position, setPosition] = useState(0);
  const [estWaitTime, setEstWaitTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [notificationPermission, setNotificationPermission] = useState('default');
  const [showCalledAlert, setShowCalledAlert] = useState(false);

  // Load state initially
  useEffect(() => {
    fetchState();
  }, [sessionToken]);

  // Socket.io Real-time event listener
  useEffect(() => {
    if (!socket || !entry) return;

    // Join rooms
    socket.emit('join_queue', entry.queueId);
    socket.emit('join_entry', entry._id);

    const handleQueueUpdate = () => {
      fetchStateSilent();
    };

    const handleCalled = (data) => {
      setShowCalledAlert(true);
      playAlertSound();
      triggerWebNotification('You are Next!', data.message || "It's your turn to be served.");
      fetchStateSilent();
    };

    const handleStatusUpdate = (data) => {
      fetchStateSilent();
    };

    socket.on('queue_updated', handleQueueUpdate);
    socket.on('called', handleCalled);
    socket.on('status_updated', handleStatusUpdate);

    return () => {
      socket.off('queue_updated', handleQueueUpdate);
      socket.off('called', handleCalled);
      socket.off('status_updated', handleStatusUpdate);
    };
  }, [socket, entry]);

  // Request browser notification permissions on mount
  useEffect(() => {
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const fetchState = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/customers/session/${sessionToken}`);
      if (res.success) {
        setEntry(res.entry);
        setPosition(res.position);
        setEstWaitTime(res.estWaitTime);
      } else {
        setError('Your waitlist session has ended.');
      }
    } catch (err) {
      setError('Waitlist session not found.');
    } finally {
      setLoading(false);
    }
  };

  const fetchStateSilent = async () => {
    try {
      const res = await api.get(`/customers/session/${sessionToken}`);
      if (res.success) {
        setEntry(res.entry);
        setPosition(res.position);
        setEstWaitTime(res.estWaitTime);
      }
    } catch (err) {
      console.warn('Silent state sync failed:', err.message);
    }
  };

  const handleLeave = async () => {
    if (window.confirm('Are you sure you want to leave the queue? You will lose your spot.')) {
      try {
        const res = await api.post(`/customers/leave/${sessionToken}`);
        if (res.success) {
          // Clean up token
          if (entry) {
            localStorage.removeItem(`qc_session_${entry.queueId}`);
          }
          navigate('/');
        }
      } catch (err) {
        setError('Failed to leave queue.');
      }
    }
  };

  const requestNotificationPermission = async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
    }
  };

  const triggerWebNotification = (title, body) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          tag: 'queue-alert',
          requireInteraction: true
        });
      } catch (e) {
        console.warn('Push notification failed:', e);
      }
    }
  };

  const playAlertSound = () => {
    try {
      const context = new (window.AudioContext || window.webkitAudioContext)();
      const osc = context.createOscillator();
      const gain = context.createGain();
      
      osc.connect(gain);
      gain.connect(context.destination);
      
      // Beep 1
      osc.frequency.setValueAtTime(587.33, context.currentTime); // D5
      gain.gain.setValueAtTime(0.1, context.currentTime);
      osc.start();
      
      // Beep 2
      setTimeout(() => {
        osc.frequency.setValueAtTime(880, context.currentTime); // A5
      }, 150);

      osc.stop(context.currentTime + 0.4);
    } catch (e) {
      console.warn('AudioContext playback failed:', e);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <span className="w-8 h-8 border-4 border-brand-600/20 border-t-brand-600 rounded-full animate-spin"></span>
      </div>
    );
  }

  if (error || !entry) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-sm glass-panel p-6 text-center border border-slate-900 rounded-2xl glow-brand">
          <AlertOctagon className="w-12 h-12 text-slate-500 mx-auto mb-4" />
          <h3 className="text-xl font-bold">Session Ended</h3>
          <p className="text-slate-400 text-xs mt-2 px-2">
            This waitlist entry is no longer active. You may have been served, removed, or left the queue.
          </p>
          <button
            onClick={() => navigate('/')}
            className="w-full bg-brand-600 hover:bg-brand-505 text-white font-bold py-3.5 px-4 rounded-xl mt-6 transition-all"
          >
            Join a Queue
          </button>
        </div>
      </div>
    );
  }

  // Display based on status
  const isServing = entry.status === 'serving';

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Background glowing effects */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-600/10 rounded-full blur-3xl pointer-events-none"></div>

      {showCalledAlert && (
        <div className="fixed inset-0 bg-brand-950/90 backdrop-blur-md z-50 flex flex-col justify-center items-center p-6 text-center">
          <div className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center mb-6 animate-bounce shadow-lg shadow-emerald-500/30">
            <CheckCircle className="w-12 h-12 text-slate-950" />
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight">You're Up!</h1>
          <p className="text-xl text-emerald-400 font-semibold mt-3">Please head over to be served</p>
          <p className="text-slate-400 text-sm max-w-md mt-2">
            The business owner is ready to serve you now. Let them know you've arrived.
          </p>
          <button
            onClick={() => {
              setShowCalledAlert(false);
              fetchState();
            }}
            className="mt-8 bg-white text-slate-950 font-bold py-3.5 px-8 rounded-xl shadow-lg transition-all hover:scale-105 active:scale-95"
          >
            I'm Ready
          </button>
        </div>
      )}

      <div className="w-full max-w-md glass-panel p-6 md:p-8 rounded-2xl border border-slate-900 glow-brand z-10">
        
        {/* Top navigation status */}
        <div className="flex justify-between items-center mb-6">
          <span className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Live Spot Tracking</span>
          <button
            onClick={fetchStateSilent}
            className="p-1.5 bg-slate-900 border border-slate-850 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all"
            title="Refresh Status"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* User Card */}
        <div className="bg-slate-900/60 border border-slate-900 rounded-2xl p-5 mb-6 text-center">
          <h2 className="text-2xl font-bold tracking-tight">{entry.name}</h2>
          <p className="text-xs text-slate-400 mt-1">
            Service: <span className="font-semibold text-slate-300">{entry.serviceType}</span>
          </p>
          <div className="inline-block mt-3 bg-slate-950 border border-slate-850 rounded-lg px-3 py-1.5 text-xs text-slate-400">
            Entry Spot: <span className="font-bold text-brand-400">#{entry.sequenceNumber}</span>
          </div>
        </div>

        {/* Position display */}
        {isServing ? (
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-6 text-center mb-6 glow-emerald">
            <Flame className="w-12 h-12 text-emerald-400 mx-auto mb-2 animate-pulse" />
            <h3 className="text-2xl font-extrabold text-emerald-400">Now Serving You</h3>
            <p className="text-xs text-slate-400 mt-1.5 px-4">
              Your name has been called. Please check in with the host or staff.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-4 text-center">
              <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">People Ahead</span>
              <span className="text-4xl font-extrabold tracking-tight text-brand-400">{position}</span>
            </div>
            
            <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-4 text-center">
              <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Est. Wait</span>
              <span className="text-4xl font-extrabold tracking-tight text-indigo-400">
                {estWaitTime} <span className="text-xs font-semibold">min</span>
              </span>
            </div>
          </div>
        )}

        {/* Notifications opt-in banner */}
        {notificationPermission === 'default' && (
          <button
            onClick={requestNotificationPermission}
            className="w-full flex items-center justify-between gap-3 bg-brand-950/40 border border-brand-900/20 hover:border-brand-500/30 p-4 rounded-xl text-left mb-6 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-500/10 flex items-center justify-center text-brand-400">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-200">Enable Desktop Alerts</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">Get notified immediately when you're next</p>
              </div>
            </div>
            <span className="text-xs text-brand-400 font-semibold underline">Opt In</span>
          </button>
        )}

        {/* Notification enabled state */}
        {notificationPermission === 'granted' && (
          <div className="flex items-center gap-2 text-[10px] text-slate-500 mb-6 bg-slate-900/20 py-2 px-3 rounded-lg w-full justify-center">
            <Bell className="w-3.5 h-3.5 text-brand-400" />
            <span>Browser alerts enabled. Feel free to minimize this tab.</span>
          </div>
        )}

        {notificationPermission === 'denied' && (
          <div className="flex items-center gap-2 text-[10px] text-slate-500 mb-6 bg-slate-900/20 py-2 px-3 rounded-lg w-full justify-center">
            <BellOff className="w-3.5 h-3.5 text-slate-500" />
            <span>Alerts blocked. Keep this tab open to monitor beeps.</span>
          </div>
        )}

        {/* Footer actions */}
        {!isServing && (
          <button
            onClick={handleLeave}
            className="w-full bg-slate-950 hover:bg-red-500/10 border border-red-500/10 hover:border-red-500/20 text-red-400 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <LogOut className="w-4 h-4" />
            <span>Leave Waitlist</span>
          </button>
        )}

        <div className="mt-8 border-t border-slate-900 pt-6 text-center text-[10px] text-slate-500 flex items-center justify-center gap-1">
          <span>Powered by</span>
          <span className="font-extrabold text-slate-400">QueueCraft</span>
          <Heart className="w-3 h-3 text-red-500 fill-red-500" />
        </div>

      </div>
    </div>
  );
}
