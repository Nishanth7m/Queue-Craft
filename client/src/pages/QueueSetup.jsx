import React, { useState, useEffect } from 'react';
import { api } from '../utils/api';
import { QRCodeSVG } from 'qrcode.react';
import { 
  Plus, Trash2, Link as LinkIcon, Download, Copy, Check, Clock, Eye, ToggleLeft, ToggleRight, X, Edit3, Settings
} from 'lucide-react';

export default function QueueSetup() {
  const [queues, setQueues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingQueueId, setEditingQueueId] = useState(null);
  const [name, setName] = useState('');
  const [serviceTypes, setServiceTypes] = useState([{ name: '', avgDuration: 15 }]);
  const [isOpen, setIsOpen] = useState(true);
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('18:00');
  
  // Share Modal State
  const [shareQueue, setShareQueue] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchQueues();
  }, []);

  const fetchQueues = async () => {
    setLoading(true);
    try {
      const res = await api.get('/queues');
      if (res.success) {
        setQueues(res.queues);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddService = () => {
    setServiceTypes([...serviceTypes, { name: '', avgDuration: 15 }]);
  };

  const handleRemoveService = (index) => {
    const updated = serviceTypes.filter((_, i) => i !== index);
    setServiceTypes(updated);
  };

  const handleServiceChange = (index, field, value) => {
    const updated = [...serviceTypes];
    if (field === 'avgDuration') {
      updated[index][field] = parseInt(value) || 0;
    } else {
      updated[index][field] = value;
    }
    setServiceTypes(updated);
  };

  const openCreateModal = () => {
    setEditingQueueId(null);
    setName('');
    setServiceTypes([{ name: '', avgDuration: 15 }]);
    setIsOpen(true);
    setOpenTime('09:00');
    setCloseTime('18:00');
    setIsModalOpen(true);
  };

  const openEditModal = (queue) => {
    setEditingQueueId(queue._id);
    setName(queue.name);
    setServiceTypes(queue.serviceTypes.map(s => ({ name: s.name, avgDuration: s.avgDuration })));
    setIsOpen(queue.settings.isOpen);
    setOpenTime(queue.settings.openTime);
    setCloseTime(queue.settings.closeTime);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Clean service types
    const cleanServices = serviceTypes.filter(s => s.name.trim() !== '');
    if (cleanServices.length === 0) {
      setError('Please add at least one valid service type.');
      return;
    }

    const payload = {
      name,
      serviceTypes: cleanServices,
      settings: {
        isOpen,
        openTime,
        closeTime,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      }
    };

    try {
      let res;
      if (editingQueueId) {
        res = await api.put(`/queues/${editingQueueId}`, payload);
      } else {
        res = await api.post('/queues', payload);
      }

      if (res.success) {
        setIsModalOpen(false);
        fetchQueues();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteQueue = async (id) => {
    if (window.confirm('Are you sure you want to delete this queue? All waiting and past data will be deleted.')) {
      try {
        const res = await api.delete(`/queues/${id}`);
        if (res.success) {
          fetchQueues();
        }
      } catch (err) {
        setError(err.message);
      }
    }
  };

  const handleToggleOpenStatus = async (queue) => {
    try {
      const res = await api.put(`/queues/${queue._id}`, {
        settings: { ...queue.settings, isOpen: !queue.settings.isOpen }
      });
      if (res.success) {
        fetchQueues();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const getShareLink = (id) => {
    return `${window.location.origin}/join/${id}`;
  };

  const copyToClipboard = (link) => {
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadQR = (queueName, id) => {
    const svg = document.getElementById(`qr-svg-${id}`);
    const xml = new XMLSerializer().serializeToString(svg);
    const svg64 = btoa(unescape(encodeURIComponent(xml)));
    const b64Start = 'data:image/svg+xml;base64,';
    const image64 = b64Start + svg64;
    
    const downloadLink = document.createElement('a');
    downloadLink.href = image64;
    downloadLink.download = `${queueName.toLowerCase().replace(/\s+/g, '-')}-qr.svg`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10 relative overflow-hidden">
      {/* Background gradients */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-brand-600/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="max-w-6xl mx-auto z-10 relative">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Queue Setup</h1>
            <p className="text-slate-400 text-sm mt-1">Configure service queues, times, and get customer share links</p>
          </div>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-500 text-white px-5 py-3 rounded-xl font-semibold shadow-lg shadow-brand-600/25 active:scale-95 transition-all"
          >
            <Plus className="w-5 h-5" />
            <span>Create New Queue</span>
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg mb-6 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <span className="w-10 h-10 border-4 border-brand-600/20 border-t-brand-600 rounded-full animate-spin"></span>
          </div>
        ) : queues.length === 0 ? (
          <div className="glass-panel text-center py-20 rounded-2xl border border-slate-800">
            <Settings className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold">No queues configured yet</h3>
            <p className="text-slate-400 text-sm max-w-md mx-auto mt-2">
              Launch your first queue to generate a shareable link and start accepting customer remote waitlist bookings.
            </p>
            <button
              onClick={openCreateModal}
              className="mt-6 inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-xl font-semibold transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Get Started</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {queues.map((queue) => {
              const link = getShareLink(queue._id);
              return (
                <div key={queue._id} className="glass-panel rounded-2xl border border-slate-800/80 p-6 flex flex-col justify-between hover:border-slate-700 transition-all hover:shadow-xl">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-xl font-bold truncate max-w-[200px] md:max-w-[300px]">{queue.name}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-xs text-slate-400">
                            {queue.settings.openTime} - {queue.settings.closeTime}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleToggleOpenStatus(queue)}
                        className="flex items-center gap-1.5 focus:outline-none transition-all"
                      >
                        {queue.settings.isOpen ? (
                          <div className="flex items-center text-emerald-400 gap-1">
                            <span className="text-xs font-semibold">Open</span>
                            <ToggleRight className="w-7 h-7 text-emerald-400" />
                          </div>
                        ) : (
                          <div className="flex items-center text-slate-500 gap-1">
                            <span className="text-xs font-semibold">Paused</span>
                            <ToggleLeft className="w-7 h-7 text-slate-600" />
                          </div>
                        )}
                      </button>
                    </div>

                    <div className="border-t border-slate-900 my-4 pt-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Offered Services</h4>
                      <div className="flex flex-wrap gap-2">
                        {queue.serviceTypes.map((service, index) => (
                          <span key={index} className="text-xs bg-slate-900 border border-slate-800 px-2.5 py-1.5 rounded-lg text-slate-300">
                            {service.name} ({service.avgDuration}m)
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-900">
                    <button
                      onClick={() => setShareQueue(queue)}
                      className="flex-1 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition-all"
                    >
                      <LinkIcon className="w-4 h-4 text-brand-400" />
                      <span>Share / QR</span>
                    </button>
                    <button
                      onClick={() => openEditModal(queue)}
                      className="p-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl transition-all"
                      title="Edit Queue Settings"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteQueue(queue._id)}
                      className="p-2.5 bg-slate-905 hover:bg-red-500/10 text-red-400 border border-red-500/20 rounded-xl transition-all"
                      title="Delete Queue"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Create/Edit Queue Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 overflow-y-auto max-h-[90vh]">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold">{editingQueueId ? 'Edit Queue' : 'Create Queue'}</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleFormSubmit} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">Queue Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Main Waitlist"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition-all"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-3">
                    <label className="block text-sm font-medium text-slate-300">Service Types</label>
                    <button
                      type="button"
                      onClick={handleAddService}
                      className="flex items-center gap-1 text-xs text-brand-400 hover:text-brand-300 font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Service</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {serviceTypes.map((service, index) => (
                      <div key={index} className="flex gap-2 items-center">
                        <input
                          type="text"
                          required
                          placeholder="e.g. Haircut"
                          className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
                          value={service.name}
                          onChange={(e) => handleServiceChange(index, 'name', e.target.value)}
                        />
                        <input
                          type="number"
                          required
                          min="1"
                          placeholder="Mins"
                          className="w-20 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white text-center focus:outline-none"
                          value={service.avgDuration}
                          onChange={(e) => handleServiceChange(index, 'avgDuration', e.target.value)}
                        />
                        {serviceTypes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveService(index)}
                            className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-1.5">Open Time</label>
                    <input
                      type="time"
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-white focus:outline-none"
                      value={openTime}
                      onChange={(e) => setOpenTime(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-1.5">Close Time</label>
                    <input
                      type="time"
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-white focus:outline-none"
                      value={closeTime}
                      onChange={(e) => setCloseTime(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 bg-slate-950 border border-slate-800 text-slate-300 py-3 rounded-xl font-semibold hover:bg-slate-800 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-brand-600 hover:bg-brand-500 text-white py-3 rounded-xl font-semibold transition-all"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Share Modal */}
        {shareQueue && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm p-6 text-center">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold">Queue Share Info</h3>
                <button onClick={() => setShareQueue(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col items-center gap-4 bg-white p-4 rounded-xl inline-block mb-6 shadow-inner">
                {/* Hidden SVG helper for download */}
                <QRCodeSVG
                  id={`qr-svg-${shareQueue._id}`}
                  value={getShareLink(shareQueue._id)}
                  size={180}
                  level="H"
                  includeMargin={true}
                />
              </div>

              <h4 className="font-bold text-white mb-1">{shareQueue.name}</h4>
              <p className="text-slate-400 text-xs px-4 mb-6">
                Customers can scan this QR code or click the link to join the queue from their mobile browser without downloading any app.
              </p>

              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-2.5 mb-6 text-left">
                <span className="text-xs text-slate-400 truncate flex-1 pl-2 select-all">
                  {getShareLink(shareQueue._id)}
                </span>
                <button
                  onClick={() => copyToClipboard(getShareLink(shareQueue._id))}
                  className="p-2 bg-brand-600 hover:bg-brand-500 rounded-lg text-white transition-all ml-2"
                  title="Copy Link"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => downloadQR(shareQueue.name, shareQueue._id)}
                  className="flex-1 bg-brand-600 hover:bg-brand-500 text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-brand-600/20 transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Download QR</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
