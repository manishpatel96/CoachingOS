import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Paperclip,
  Download,
  FileText,
  Users,
  Search,
  X,
  Wifi,
  WifiOff,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { connectChatSocket } from '../services/socket';
import { useAuth } from '../app/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Button, Badge, PageHero, PageSkeleton } from '../components/ui/Primitives';

export default function ChatPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [contacts, setContacts] = useState({ batches: [], peers: [] });
  const [loading, setLoading] = useState(true);
  const [activeChannel, setActiveChannel] = useState(null); // { type: 'batch'|'direct', id, name, subtitle }
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [typingLabel, setTypingLabel] = useState('');

  const bottomRef = useRef(null);
  const activeChannelRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    activeChannelRef.current = activeChannel;
  }, [activeChannel]);

  const loadContacts = async () => {
    try {
      const res = await api.get('/chat/contacts');
      const d = res.data.data || { batches: [], peers: [] };
      setContacts(d);

      if (!activeChannelRef.current) {
        if (d.peers?.[0]) {
          setActiveChannel({
            type: 'direct',
            id: d.peers[0].id,
            name: d.peers[0].name,
            subtitle: d.peers[0].designation || d.peers[0].role_slug,
          });
        } else if (d.batches?.[0]) {
          setActiveChannel({
            type: 'batch',
            id: d.batches[0].id,
            name: d.batches[0].name,
            subtitle: `Batch Doubt Room • ${d.batches[0].student_count} students`,
          });
        }
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load chat contacts', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async (channel) => {
    if (!channel) return;
    try {
      const params = channel.type === 'batch' ? { batchId: channel.id } : { peerUserId: channel.id };
      const res = await api.get('/chat/messages', { params });
      setMessages(res.data.data || []);
      setContacts((prev) => ({
        ...prev,
        peers: prev.peers.map((p) =>
          channel.type === 'direct' && Number(p.id) === Number(channel.id) ? { ...p, unread_count: 0 } : p
        ),
      }));
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load messages', 'error');
    }
  };

  useEffect(() => {
    loadContacts();

    const sock = connectChatSocket();
    setSocketConnected(sock.connected);

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onOnlineUsers = (ids) => setOnlineUserIds(Array.isArray(ids) ? ids.map(Number) : []);

    const onIncomingMessage = (msg) => {
      const ch = activeChannelRef.current;
      const matchesCurrent =
        ch &&
        ((ch.type === 'batch' && msg.channel_type === 'batch' && Number(msg.batch_id) === Number(ch.id)) ||
          (ch.type === 'direct' &&
            msg.channel_type === 'direct' &&
            ((Number(msg.sender_user_id) === Number(ch.id) && Number(msg.recipient_user_id) === Number(user?.id)) ||
              (Number(msg.sender_user_id) === Number(user?.id) && Number(msg.recipient_user_id) === Number(ch.id)))));

      if (matchesCurrent) {
        setMessages((prev) => (prev.some((m) => Number(m.id) === Number(msg.id)) ? prev : [...prev, msg]));
      }
      loadContacts();
    };

    const onTyping = (payload) => {
      const ch = activeChannelRef.current;
      if (!ch || !payload) return;
      const matches =
        (ch.type === 'batch' && payload.channelType === 'batch' && Number(payload.batchId) === Number(ch.id) && Number(payload.senderId) !== Number(user?.id)) ||
        (ch.type === 'direct' && payload.channelType === 'direct' && Number(payload.senderId) === Number(ch.id));

      if (matches) {
        setTypingLabel(payload.isTyping ? `${payload.senderName} is typing...` : '');
      }
    };

    sock.on('connect', onConnect);
    sock.on('disconnect', onDisconnect);
    sock.on('chat:online-users', onOnlineUsers);
    sock.on('chat:message', onIncomingMessage);
    sock.on('chat:typing', onTyping);

    return () => {
      sock.off('connect', onConnect);
      sock.off('disconnect', onDisconnect);
      sock.off('chat:online-users', onOnlineUsers);
      sock.off('chat:message', onIncomingMessage);
      sock.off('chat:typing', onTyping);
    };
  }, [user?.id]);

  useEffect(() => {
    if (activeChannel) {
      setTypingLabel('');
      loadMessages(activeChannel);
    }
  }, [activeChannel?.type, activeChannel?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingLabel]);

  const emitTypingState = (isTyping) => {
    if (!activeChannel) return;
    const sock = connectChatSocket();
    sock.emit('chat:typing', {
      channelType: activeChannel.type,
      batchId: activeChannel.type === 'batch' ? activeChannel.id : undefined,
      recipientUserId: activeChannel.type === 'direct' ? activeChannel.id : undefined,
      isTyping,
    });
  };

  const handleTextChange = (val) => {
    setText(val);
    emitTypingState(true);
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => emitTypingState(false), 1200);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeChannel || (!text.trim() && !file)) return;
    setSending(true);
    emitTypingState(false);

    try {
      const fd = new FormData();
      fd.append('channel_type', activeChannel.type);
      if (activeChannel.type === 'batch') fd.append('batch_id', String(activeChannel.id));
      else fd.append('recipient_user_id', String(activeChannel.id));
      if (text.trim()) fd.append('message_text', text.trim());
      if (file) fd.append('file', file);

      const res = await api.post('/chat/messages', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const created = res.data.data;
      setMessages((prev) => (prev.some((m) => Number(m.id) === Number(created.id)) ? prev : [...prev, created]));
      setText('');
      setFile(null);
      loadContacts();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) return <PageSkeleton />;

  const q = search.trim().toLowerCase();
  const filteredBatches = contacts.batches.filter((b) => !q || b.name.toLowerCase().includes(q));
  const filteredPeers = contacts.peers.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.designation || '').toLowerCase().includes(q));

  return (
    <div className="space-y-5">
      <PageHero
        badge="Real-Time Socket.IO Messaging"
        icon={MessageSquare}
        title="Live Faculty–Student"
        highlight="Chat & PDF Sharing"
        subtitle="Collaborate cleanly inside batch doubt rooms or direct 1-on-1 channels with instant PDF study material sharing."
        pills={[
          { label: 'Batch Rooms', value: contacts.batches.length, className: 'text-cyan-200' },
          { label: 'Contacts', value: contacts.peers.length, className: 'text-emerald-200' },
          { label: 'Online', value: onlineUserIds.length, className: 'text-amber-200' },
        ]}
        actions={
          <Badge tone={socketConnected ? 'emerald' : 'amber'} pulse={socketConnected} className="bg-white/95 shadow-sm px-3 py-1.5 text-xs">
            {socketConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {socketConnected ? 'Socket.IO Live Connected' : 'Connecting Realtime...'}
          </Badge>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[72vh] min-h-[520px]">
        {/* Left Contacts & Batch Rooms */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search teachers, students, or batches..."
                className="w-full rounded-xl bg-slate-50 border border-slate-200 pl-8 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredBatches.length > 0 && (
              <div className="p-2">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Users className="h-3 w-3" /> Batch Doubt Rooms
                </div>
                {filteredBatches.map((b) => {
                  const selected = activeChannel?.type === 'batch' && Number(activeChannel.id) === Number(b.id);
                  return (
                    <button
                      key={`batch-${b.id}`}
                      onClick={() =>
                        setActiveChannel({
                          type: 'batch',
                          id: b.id,
                          name: b.name,
                          subtitle: `Batch Room • ${b.student_count} students`,
                        })
                      }
                      className={`w-full text-left rounded-xl px-3 py-2.5 text-xs transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        selected ? 'bg-blue-600 text-white shadow-sm' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{b.name}</div>
                        <div className={`text-[11px] truncate ${selected ? 'text-blue-100' : 'text-slate-500'}`}>
                          {b.last_message || `${b.student_count} students`}
                        </div>
                      </div>
                      <Badge tone={selected ? 'blue' : 'slate'}>Room</Badge>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="p-2">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Direct Messages ({filteredPeers.length})
              </div>
              {filteredPeers.length ? (
                filteredPeers.map((p) => {
                  const selected = activeChannel?.type === 'direct' && Number(activeChannel.id) === Number(p.id);
                  const online = onlineUserIds.includes(Number(p.id)) || p.is_online;
                  return (
                    <button
                      key={`peer-${p.id}`}
                      onClick={() =>
                        setActiveChannel({
                          type: 'direct',
                          id: p.id,
                          name: p.name,
                          subtitle: p.batch_name ? `${p.designation} • ${p.batch_name}` : p.designation || p.role_slug,
                        })
                      }
                      className={`w-full text-left rounded-xl px-3 py-2.5 text-xs transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        selected ? 'bg-blue-600 text-white shadow-sm' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold ${
                              selected ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
                            }`}
                          >
                            {p.name.slice(0, 2).toUpperCase()}
                          </div>
                          {online && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold truncate">{p.name}</div>
                          <div className={`text-[11px] truncate ${selected ? 'text-blue-100' : 'text-slate-500'}`}>
                            {p.last_message || p.designation || p.role_slug}
                          </div>
                        </div>
                      </div>
                      {Number(p.unread_count) > 0 && (
                        <span className="rounded-full bg-rose-500 text-white px-1.5 py-0.5 text-[10px] font-bold">
                          {p.unread_count}
                        </span>
                      )}
                    </button>
                  );
                })
              ) : (
                <p className="p-4 text-center text-xs text-slate-400">No contacts matched</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Chat Window */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col overflow-hidden">
          {activeChannel ? (
            <>
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">{activeChannel.name}</h2>
                  <p className="text-[11px] text-slate-500">{activeChannel.subtitle}</p>
                </div>
                {typingLabel && <span className="text-xs font-semibold text-blue-600 animate-pulse">{typingLabel}</span>}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
                {messages.length ? (
                  messages.map((m) => {
                    const isMine = Number(m.sender_user_id) === Number(user?.id);
                    return (
                      <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs shadow-xs ${
                            isMine
                              ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                          }`}
                        >
                          <div className={`text-[10px] font-bold mb-1 ${isMine ? 'text-blue-100' : 'text-blue-700'}`}>
                            {m.sender_name} {m.sender_role ? `(${m.sender_role})` : ''}
                          </div>

                          {m.message_text && <p className="whitespace-pre-wrap leading-relaxed">{m.message_text}</p>}

                          {m.has_attachment && m.attachment_url && (
                            <div
                              className={`mt-2 rounded-xl p-2.5 flex items-center justify-between gap-3 border ${
                                isMine
                                  ? 'bg-white/15 border-white/25 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText className="h-4 w-4 shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-semibold truncate">{m.attachment_name}</div>
                                  {m.attachment_size && (
                                    <div className={`text-[10px] ${isMine ? 'text-blue-100' : 'text-slate-500'}`}>
                                      {(m.attachment_size / 1024).toFixed(0)} KB
                                    </div>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => downloadProtectedFile(m.attachment_url, m.attachment_name || 'attachment.pdf')}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                                  isMine ? 'bg-white text-blue-700 hover:bg-blue-50' : 'bg-blue-600 text-white hover:bg-blue-700'
                                }`}
                              >
                                <Download className="h-3 w-3" /> Open
                              </button>
                            </div>
                          )}

                          <div className={`mt-1 text-[10px] text-right ${isMine ? 'text-blue-100/80' : 'text-slate-400'}`}>
                            {new Date(m.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs">
                    <MessageSquare className="h-8 w-8 mb-2 opacity-40" />
                    No messages yet. Ask a doubt or share PDF study notes!
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form onSubmit={handleSend} className="p-3 border-t border-slate-100 bg-white space-y-2">
                {file && (
                  <div className="flex items-center justify-between rounded-xl bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs text-blue-800">
                    <span className="flex items-center gap-2 font-semibold truncate">
                      <FileText className="h-4 w-4 text-blue-600" /> {file.name} ({(file.size / 1024).toFixed(0)} KB)
                    </span>
                    <button type="button" onClick={() => setFile(null)} className="text-slate-500 hover:text-rose-600 cursor-pointer">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <label
                    title="Attach PDF or Document"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 cursor-pointer transition-colors"
                  >
                    <Paperclip className="h-4 w-4" />
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <input
                    value={text}
                    onChange={(e) => handleTextChange(e.target.value)}
                    placeholder={`Message ${activeChannel.name} or attach PDF notes...`}
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <Button type="submit" disabled={sending || (!text.trim() && !file)} size="sm">
                    <Send className="h-3.5 w-3.5" /> {sending ? 'Sending' : 'Send'}
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              Select a teacher, student, or batch room to begin live chat.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
