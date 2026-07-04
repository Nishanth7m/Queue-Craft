import React, { useState, useEffect } from 'react';
import { api } from '../utils/api';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { 
  Users, Play, CheckCircle, XCircle, ArrowUp, ArrowDown, UserPlus, Clock, ToggleLeft, ToggleRight, MessageCircle, Volume2
} from 'lucide-react';

export default function BusinessDashboard() {
  const socket = useSocket();
  const { user } = useAuth();
  
  const [queues, setQueues] = useState([]);
  const [selectedQueueId, setSelectedQueueId] = useState('');
  const [selectedQueue, setSelectedQueue] = useState(null);
  
  const [entries, setEntries] = useState([]); // Serving + Waiting
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Add Customer State
  const [showAddForm, setShowAddForm] = useState(false);
  const [walkinName, setWalkinName] = useState('');
  const [walkinContact, setWalkinContact] = useState('');
  const [walkinService, setWalkinService] = useState('');

  useEffect(() => {
    fetchQueues();
  }, []);

  useEffect(() => {
    if (selectedQueueId) {
      fetchQueueDetails(selectedQueueId);
      fetchQueueLine(selectedQueueId);
      fetchHistory(selectedQueueId);
    }
  }, [selectedQueueId]);

  // Socket.io Listener for real-time dashboard updates
  useEffect(() => {
    if (!socket || !selectedQueueId) return;

    // Join the business socket room
    socket.emit('join_business', user?.id);

    const handleDashboardUpdate = (data) => {
      if (data.queueId === selectedQueueId) {
        fetchQueueLine(selectedQueueId);
        fetchHistory(selectedQueueId);
      }
    };

    socket.on('dashboard_updated', handleDashboardUpdate);

    return () => {
      socket.off('dashboard_updated', handleDashboardUpdate);
    };
  }, [socket, selectedQueueId, user]);

  const fetchQueues = async () => {
    try {
      const res = await api.get('/queues');
      if (res.success && res.queues.length > 0) {
        setQueues(res.queues);
        setSelectedQueueId(res.queues[0]._id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      setError('Failed to fetch queues.');
      setLoading(false);
    }
  };

  const fetchQueueDetails = async (id) => {
    try {
      const res = await api.get(`/queues/${id}`);
      if (res.success) {
        setSelectedQueue(res.queue);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchQueueLine = async (id) => {
    setLoading(true);
    try {
      const res = await api.get(`/customers/queue/${id}`);
      if (res.success) {
        setEntries(res.entries);
      }
    } catch (err) {
      setError('Failed to fetch queue waitlist.');
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async (id) => {
    try {
      const res = await api.get(`/customers/queue/${id}/history?limit=5`);
      if (res.success) {
        setHistory(res.entries);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCallNext = async () => {
    try {
      const res = await api.post(`/customers/queue/${selectedQueueId}/next`);
      if (res.success && res.entry) {
        // Play notification sound
        playAlertSound();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStatusUpdate = async (entryId, status) => {
    try {
      const res = await api.put(`/customers/${entryId}/status`, { status });
      if (res.success) {
        fetchQueueLine(selectedQueueId);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  // Move customer up or down in waitlist ordering
  const handleMove = async (index, direction) => {
    const waiting = entries.filter(e => e.status === 'waiting');
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    
    if (targetIndex < 0 || targetIndex >= waiting.length) return;

    // Swap elements in the array
    const updatedWaiting = [...waiting];
    const temp = updatedWaiting[index];
    updatedWaiting[index] = updatedWaiting[targetIndex];
    updatedWaiting[targetIndex] = temp;

    // Build the ordered array of IDs
    const orderedIds = updatedWaiting.map(e => e._id);

    try {
      const res = await api.put('/customers/reorder', {
        queueId: selectedQueueId,
        orderedIds
      });
      if (res.success) {
        // Optimistically update or wait for socket event
        fetchQueueLine(selectedQueueId);
      }
    } catch (err) {
      setError('Failed to reorder list.');
    }
  };

  const handleToggleQueueOpen = async () => {
    if (!selectedQueue) return;
    try {
      const nextOpenState = !selectedQueue.settings.isOpen;
      const res = await api.put(`/queues/${selectedQueueId}`, {
        settings: { ...selectedQueue.settings, isOpen: nextOpenState }
      });
      if (res.success) {
        setSelectedQueue(res.queue);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddWalkin = async (e) => {
    e.preventDefault();
    setError('');

    if (!walkinName || !walkinService) {
      setError('Name and service are required');
      return;
    }

    try {
      const res = await api.post('/customers/join', {
        queueId: selectedQueueId,
        name: walkinName,
        contact: walkinContact || 'walk-in', // Fallback for walk-in
        serviceType: walkinService
      });

      if (res.success) {
        setWalkinName('');
        setWalkinContact('');
        setWalkinService('');
        setShowAddForm(false);
        fetchQueueLine(selectedQueueId);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const playAlertSound = () => {
    try {
      const context = new (window.AudioContext || window.webkitAudioContext)();
      const osc = context.createOscillator();
      const gain = context.createGain();
      
      osc.connect(gain);
      gain.connect(context.destination);
      
      osc.frequency.setValueAtTime(880, context.currentTime); // High pitch A5
      gain.gain.setValueAtTime(0.1, context.currentTime);
      
      osc.start();
      osc.stop(context.currentTime + 0.15); // Beep duration
    } catch (e) {
      console.warn('Audio play failed:', e);
    }
  };

  // Group entries by status
  const servingEntries = entries.filter(e => e.status === 'serving');
  const waitingEntries = entries.filter(e => e.status === 'waiting');

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-brand-600/5 rounded-full blur-3xl pointer-events-none"></div>

      <div className="max-w-7xl mx-auto z-10 relative">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 border-b border-slate-900 pb-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Select Queue</label>
              <select
                className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-brand-500 font-semibold"
                value={selectedQueueId}
                onChange={(e) => setSelectedQueueId(e.target.value)}
              >
                {queues.map(q => (
                  <option key={q._id} value={q._id}>{q.name}</option>
                ))}
              </select>
            </div>

            {selectedQueue && (
              <div className="flex items-center gap-3 mt-4 md:mt-5 bg-slate-900/60 border border-slate-900 rounded-xl px-4 py-2">
                <span className="text-xs text-slate-400">Status:</span>
                <button
                  onClick={handleToggleQueueOpen}
                  className="flex items-center gap-1.5 focus:outline-none transition-all"
                >
                  {selectedQueue.settings.isOpen ? (
                    <span className="text-emerald-400 text-xs font-bold flex items-center gap-1">
                      <ToggleRight className="w-6 h-6" /> Accepting Joins
                    </span>
                  ) : (
                    <span className="text-slate-500 text-xs font-bold flex items-center gap-1">
                      <ToggleLeft className="w-6 h-6 text-slate-700" /> Paused
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex-1 md:flex-initial flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800 px-4 py-3 rounded-xl font-semibold transition-all"
            >
              <UserPlus className="w-4 h-4 text-brand-400" />
              <span>Add Walk-in</span>
            </button>

            <button
              onClick={handleCallNext}
              disabled={waitingEntries.length === 0}
              className="flex-1 md:flex-initial flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-500 disabled:bg-slate-900 disabled:text-slate-600 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-brand-600/20 active:scale-95 transition-all"
            >
              <Play className="w-4 h-4" />
              <span>Call Next</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm flex justify-between items-center">
            <span>{error}</span>
            <button onClick={() => setError('')} className="font-semibold text-xs underline">Dismiss</button>
          </div>
        )}

        {/* Walk-in Add Form */}
        {showAddForm && selectedQueue && (
          <div className="glass-panel border border-brand-500/25 p-6 rounded-2xl mb-8 glow-brand animate-pulse-slow">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-brand-400" /> Add Walk-in Customer
            </h3>
            <form onSubmit={handleAddWalkin} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Customer Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
                  value={walkinName}
                  onChange={(e) => setWalkinName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Contact (Phone/Email - optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 555-0199 or SMS notification"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
                  value={walkinContact}
                  onChange={(e) => setWalkinContact(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Select Service</label>
                <select
                  required
                  className="w-full bg-slate-955 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
                  value={walkinService}
                  onChange={(e) => setWalkinService(e.target.value)}
                >
                  <option value="">-- Choose --</option>
                  {selectedQueue.serviceTypes.map((s, idx) => (
                    <option key={idx} value={s.name}>{s.name} ({s.avgDuration}m)</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 bg-brand-600 hover:bg-brand-505 text-white py-2.5 rounded-xl text-sm font-bold transition-all"
                >
                  Add to Line
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="bg-slate-950 border border-slate-800 text-slate-400 px-4 py-2.5 rounded-xl text-sm transition-all"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Dashboard Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <span className="w-10 h-10 border-4 border-brand-600/20 border-t-brand-600 rounded-full animate-spin"></span>
          </div>
        ) : queues.length === 0 ? (
          <div className="glass-panel text-center py-20 rounded-2xl border border-slate-800">
            <Users className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold">No active queues found</h3>
            <p className="text-slate-400 text-sm mt-2">Create a queue first in the "Queue Setup" tab to manage client entries.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Left/Middle: Waitlist Management */}
            <div className="lg:col-span-2 space-y-8">
              
              {/* Section: Now Serving */}
              <div className="glass-panel border border-slate-900 rounded-2xl p-6">
                <h2 className="text-xl font-bold flex items-center gap-2 text-brand-400 mb-6">
                  <Volume2 className="w-5 h-5" /> Now Serving
                </h2>
                
                {servingEntries.length === 0 ? (
                  <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-xl py-8 text-center text-slate-500 text-sm">
                    No customers are currently being served. Click "Call Next" above to pull the next person.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {servingEntries.map((customer) => (
                      <div key={customer._id} className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
                        <div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm bg-brand-600/20 border border-brand-600/30 text-brand-400 px-2.5 py-0.5 rounded-full font-bold">
                              # {customer.sequenceNumber}
                            </span>
                            <h3 className="text-lg font-bold">{customer.name}</h3>
                          </div>
                          <p className="text-xs text-slate-400 mt-1 pl-1">
                            Service: <span className="font-semibold text-slate-300">{customer.serviceType}</span> | Contact: {customer.contact}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleStatusUpdate(customer._id, 'completed')}
                            className="flex-1 md:flex-initial flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg shadow-emerald-600/10 transition-all"
                          >
                            <CheckCircle className="w-4 h-4" />
                            <span>Complete</span>
                          </button>
                          <button
                            onClick={() => handleStatusUpdate(customer._id, 'no-show')}
                            className="flex-1 md:flex-initial flex items-center justify-center gap-1.5 bg-slate-950 hover:bg-red-500/15 text-red-400 border border-red-500/10 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>No-Show</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section: Waiting Line */}
              <div className="glass-panel border border-slate-900 rounded-2xl p-6">
                <h2 className="text-xl font-bold flex items-center gap-2 text-slate-300 mb-6">
                  <Users className="w-5 h-5 text-brand-400" /> Waiting Line ({waitingEntries.length})
                </h2>

                {waitingEntries.length === 0 ? (
                  <div className="border border-dashed border-slate-800 rounded-xl py-12 text-center text-slate-500 text-sm">
                    The waiting line is empty.
                  </div>
                ) : (
                  <div className="space-y-3 overflow-y-auto max-h-[500px] pr-1">
                    {waitingEntries.map((customer, index) => (
                      <div key={customer._id} className="bg-slate-900/50 border border-slate-850 hover:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <span className="text-xs bg-slate-800 border border-slate-700 text-slate-300 px-2 py-0.5 rounded font-bold w-12 text-center">
                            #{customer.sequenceNumber}
                          </span>
                          <div>
                            <h4 className="font-bold text-slate-200">{customer.name}</h4>
                            <p className="text-xs text-slate-500">{customer.serviceType} | {customer.contact}</p>
                          </div>
                        </div>

                        {/* Reordering and Actions */}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleMove(index, 'up')}
                            disabled={index === 0}
                            className="p-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-850 rounded-lg text-slate-400 disabled:opacity-30 disabled:pointer-events-none transition-all"
                            title="Move Up"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleMove(index, 'down')}
                            disabled={index === waitingEntries.length - 1}
                            className="p-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-850 rounded-lg text-slate-400 disabled:opacity-30 disabled:pointer-events-none transition-all"
                            title="Move Down"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleStatusUpdate(customer._id, 'no-show')}
                            className="p-1.5 bg-slate-950 hover:bg-red-500/10 border border-red-500/10 rounded-lg text-red-400 transition-all ml-2"
                            title="Mark No-Show"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Right Sidebar: Recent Activity History */}
            <div className="space-y-6">
              <div className="glass-panel border border-slate-900 rounded-2xl p-6">
                <h2 className="text-lg font-bold flex items-center gap-2 text-slate-400 mb-6">
                  <Clock className="w-4 h-4 text-brand-400" /> Recent Activities
                </h2>

                {history.length === 0 ? (
                  <p className="text-slate-600 text-sm py-4 text-center">No completed bookings yet today.</p>
                ) : (
                  <div className="space-y-4">
                    {history.map((h) => (
                      <div key={h._id} className="border-l-2 border-slate-800 pl-4 py-1 relative">
                        <span className={`absolute -left-1.5 top-2.5 w-3 h-3 rounded-full border border-slate-950 ${
                          h.status === 'completed' ? 'bg-emerald-500' : h.status === 'no-show' ? 'bg-red-500' : 'bg-slate-500'
                        }`}></span>
                        <div className="flex justify-between items-start">
                          <h4 className="font-bold text-sm text-slate-300">{h.name}</h4>
                          <span className="text-[10px] text-slate-500">
                            {new Date(h.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {h.serviceType} — <span className="capitalize">{h.status.replace('-', ' ')}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
