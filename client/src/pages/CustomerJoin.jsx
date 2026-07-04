import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import { Users, Clock, AlertTriangle, Play, HelpCircle } from 'lucide-react';

export default function CustomerJoin() {
  const { queueId } = useParams();
  const navigate = useNavigate();

  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Form State
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Auto-redirect if session already exists
  useEffect(() => {
    const checkActiveSession = async () => {
      const existingToken = localStorage.getItem(`qc_session_${queueId}`);
      if (existingToken) {
        try {
          const res = await api.get(`/customers/session/${existingToken}`);
          if (res.success && res.entry) {
            // Re-routing to live view
            navigate(`/live/${existingToken}`);
          }
        } catch (err) {
          // Token is old or expired, clear it
          localStorage.removeItem(`qc_session_${queueId}`);
        }
      }
    };
    checkActiveSession();
  }, [queueId, navigate]);

  useEffect(() => {
    fetchQueueDetails();
  }, [queueId]);

  const fetchQueueDetails = async () => {
    try {
      const res = await api.get(`/queues/${queueId}`);
      if (res.success) {
        setQueue(res.queue);
      } else {
        setError('Queue configuration not found.');
      }
    } catch (err) {
      setError('Could not connect to waitlist server.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    
    // Quick local validation
    const cleanContact = contact.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanContact);
    const isPhone = /^\+?[0-9]{7,15}$/.test(cleanContact.replace(/[-() ]/g, ''));
    
    if (!isEmail && !isPhone) {
      setError('Please provide a valid email address or phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/customers/join', {
        queueId,
        name,
        contact: cleanContact,
        serviceType
      });

      if (res.success && res.sessionToken) {
        localStorage.setItem(`qc_session_${queueId}`, res.sessionToken);
        navigate(`/live/${res.sessionToken}`);
      }
    } catch (err) {
      setError(err.message || 'Failed to join waitlist. Please check details.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <span className="w-8 h-8 border-4 border-brand-600/20 border-t-brand-600 rounded-full animate-spin"></span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-brand-600/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="w-full max-w-md glass-panel p-6 md:p-8 rounded-2xl border border-slate-900 glow-brand z-10">
        
        {/* Profile Header */}
        {queue && (
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold tracking-tight">{queue.name}</h1>
            <p className="text-slate-400 text-xs mt-1">Remote Digital Waiting Line</p>
            
            <div className="flex items-center justify-center gap-4 mt-4 bg-slate-900/60 border border-slate-900 rounded-xl py-3 px-4">
              <div className="flex items-center gap-1">
                <Clock className="w-4 h-4 text-brand-400" />
                <span className="text-xs text-slate-300">{queue.settings.openTime} - {queue.settings.closeTime}</span>
              </div>
              <div className="w-1.5 h-1.5 bg-slate-800 rounded-full"></div>
              <div>
                {queue.settings.isOpen ? (
                  <span className="text-xs text-emerald-400 font-bold">Accepting Joins</span>
                ) : (
                  <span className="text-xs text-red-400 font-bold">Closed</span>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-500/15 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl mb-5 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {queue && !queue.settings.isOpen ? (
          <div className="text-center py-8">
            <AlertTriangle className="w-12 h-12 text-slate-500 mx-auto mb-3" />
            <h3 className="font-bold text-slate-300">Waitlist is currently closed</h3>
            <p className="text-slate-500 text-xs mt-2 px-4">
              This business is currently not accepting remote entries. Please contact them directly or join during operational hours.
            </p>
          </div>
        ) : (
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Your Name</label>
              <input
                type="text"
                required
                className="w-full bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-brand-500"
                placeholder="e.g. Alex Smith"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Email or Phone Number</label>
              <input
                type="text"
                required
                className="w-full bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-brand-500"
                placeholder="alex@email.com or +123456789"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
              />
              <span className="block text-[10px] text-slate-500 mt-1 pl-1">
                Used to fetch your position if you reload the tab.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Select Service</label>
              <select
                required
                className="w-full bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-500"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
              >
                <option value="">-- Choose a Service --</option>
                {queue && queue.serviceTypes.map((s, idx) => (
                  <option key={idx} value={s.name}>
                    {s.name} (est. {s.avgDuration} mins)
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-brand-600 hover:bg-brand-500 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-brand-600/30 transition-all active:scale-95 disabled:opacity-50 mt-4"
            >
              {submitting ? (
                <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />
                  <span>Join Waitlist</span>
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-8 border-t border-slate-900 pt-6 text-center text-[10px] text-slate-500">
          No app download required. Live position updates in real time.
        </div>
      </div>
    </div>
  );
}
