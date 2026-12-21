import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, Appointment, User } from './api';

const STATUS_LABELS: Record<Appointment['status'], string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

function formatBrPhone(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : '';
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function slugify(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatPrice(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function buildWhatsAppUrl(appt: Appointment, isStaff: boolean) {
  const targetPhone = isStaff ? appt.clientPhone : appt.professionalPhone;
  const digits = (targetPhone || '').replace(/\D/g, '');
  const msg = isStaff
    ? `Olá, ${appt.clientName}! Passando para confirmar seu agendamento no Mãos de Seda: ${appt.serviceName} em ${formatDateTime(appt.startsAt)}.`
    : `Olá, ${appt.professionalName}! Agendei ${appt.serviceName} no Mãos de Seda para ${formatDateTime(appt.startsAt)}.`;
  if (!digits) {
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }
  const phone = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

function MonthCalendar({
  daysMap,
  selectedDate,
  onSelectDate,
  onMonthChange,
}: {
  daysMap: Record<string, string[]>;
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  onMonthChange: (monthStr: string) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  function changeMonth(delta: number) {
    const next = new Date(year, month + delta, 1);
    setCursor(next);
    onMonthChange(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  }

  const cells: Array<{ day: number; dateStr: string; available: boolean } | null> = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const dateStr = `${year}-${mm}-${dd}`;
    const slots = daysMap[dateStr] || [];
    cells.push({ day: d, dateStr, available: slots.length > 0 });
  }

  return (
    <div className="calendar-box">
      <div className="calendar-header">
        <button type="button" onClick={() => changeMonth(-1)}>
          ‹
        </button>
        <strong style={{ textTransform: 'capitalize' }}>{monthLabel}</strong>
        <button type="button" onClick={() => changeMonth(1)}>
          ›
        </button>
      </div>
      <div className="calendar-grid">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((w, i) => (
          <div key={i} className="calendar-weekday">
            {w}
          </div>
        ))}
        {cells.map((cell, idx) =>
          cell ? (
            <button
              key={cell.dateStr}
              type="button"
              disabled={!cell.available}
              onClick={() => onSelectDate(cell.dateStr)}
              className={`calendar-day ${cell.available ? 'cal-available' : 'cal-unavailable'} ${
                selectedDate === cell.dateStr ? 'cal-selected' : ''
              }`}
            >
              {cell.day}
            </button>
          ) : (
            <div key={`empty-${idx}`} />
          )
        )}
      </div>
    </div>
  );
}

function AuthScreen({ onSuccess }: { onSuccess: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loginMutation = useMutation({
    mutationFn: api.login,
    onSuccess: (data) => onSuccess(data.user),
    onError: (err: Error) => setError(err.message),
  });

  const registerMutation = useMutation({
    mutationFn: api.register,
    onSuccess: (data) => onSuccess(data.user),
    onError: (err: Error) => setError(err.message),
  });

  const isPending = loginMutation.isPending || registerMutation.isPending;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === 'login') {
      loginMutation.mutate({ email, password });
    } else {
      registerMutation.mutate({ name, email, phone: phone || undefined, password });
    }
  }

  return (
    <main className="auth-container">
      <section className="card">
        <div className="brand-header">
          <img src="/logo.jpg" alt="Mãos de Seda" className="brand-logo" />
          <div>
            <h1>Mãos de Seda</h1>
            <p className="subtitle">Agendamento de manicure, pedicure e cuidados com as unhas</p>
          </div>
        </div>

        <div className="tabs">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Entrar
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Criar conta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form">
          {mode === 'register' && (
            <>
              <label>
                Nome completo
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Ex.: Maria Silva"
                />
              </label>
              <label>
                WhatsApp / Telefone
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatBrPhone(e.target.value))}
                  placeholder="(11) 99999-9999"
                />
              </label>
            </>
          )}

          <label>
            E-mail
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="voce@exemplo.com"
            />
          </label>

          <label>
            Senha
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Mínimo 8 caracteres"
            />
          </label>

          {error && <p className="error" role="alert">{error}</p>}

          <button type="submit" disabled={isPending} className="primary">
            {isPending ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Cadastrar'}
          </button>
        </form>
      </section>
    </main>
  );
}

function Dashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const queryClient = useQueryClient();
  const isStaff = user.role === 'admin' || user.role === 'professional';
  const pathSlug = window.location.pathname.replace(/^\/+|\/+$/g, '');
  const initialProQuery = new URLSearchParams(window.location.search).get('pro') || '';
  const hasProTarget = Boolean(pathSlug || initialProQuery);
  const [tab, setTab] = useState<'agenda' | 'book' | 'products' | 'availability' | 'services' | 'profile' | 'admin'>(
    hasProTarget ? 'book' : 'agenda'
  );

  // Profile form state
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone || '');
  const [profileSlug, setProfileSlug] = useState(user.slug || slugify(user.name));
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Product form state
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImage, setProdImage] = useState('');
  const [prodPrice, setProdPrice] = useState('15');
  const [prodStock, setProdStock] = useState('10');
  const [prodProfId, setProdProfId] = useState('');

  // Availability form state
  const [ruleType, setRuleType] = useState<'weekly' | 'date'>('weekly');
  const [dayOfWeek, setDayOfWeek] = useState('1');
  const [specificDate, setSpecificDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [isAvailable, setIsAvailable] = useState(true);
  const [availProfId, setAvailProfId] = useState(String(user.id));

  // Booking form state
  const [serviceId, setServiceId] = useState('');
  const [professionalId, setProfessionalId] = useState(initialProQuery);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [notes, setNotes] = useState('');
  const [bookError, setBookError] = useState<string | null>(null);

  // Admin user form state
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRole, setNewUserRole] = useState<User['role']>('professional');
  const [newUserError, setNewUserError] = useState<string | null>(null);

  // Service form state
  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcImage, setSvcImage] = useState('');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcPrice, setSvcPrice] = useState('65');
  const [svcIsPackage, setSvcIsPackage] = useState(false);

  const { data: apptsData } = useQuery({
    queryKey: ['appointments'],
    queryFn: api.listAppointments,
  });

  const { data: servicesData } = useQuery({
    queryKey: ['services', isStaff],
    queryFn: () => api.listServices(isStaff),
  });

  const { data: profsData } = useQuery({
    queryKey: ['professionals'],
    queryFn: api.listProfessionals,
  });

  const matchedPro = profsData?.professionals.find(
    (p) => (pathSlug && (p.slug || slugify(p.name)) === pathSlug) || (initialProQuery && String(p.id) === initialProQuery)
  );
  const effectiveProId = professionalId || (matchedPro ? String(matchedPro.id) : '');

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: api.listUsers,
    enabled: user.role === 'admin',
  });

  const { data: availabilityData } = useQuery({
    queryKey: ['availability', availProfId],
    queryFn: () => api.listAvailability(Number(availProfId)),
    enabled: isStaff,
  });

  const { data: slotsData } = useQuery({
    queryKey: ['slots', effectiveProId, serviceId, calendarMonth],
    queryFn: () => api.getSlots(Number(effectiveProId), Number(serviceId), calendarMonth),
    enabled: Boolean(effectiveProId && serviceId),
  });

  const { data: productsData } = useQuery({
    queryKey: ['products', isStaff, matchedPro?.id || initialProQuery],
    queryFn: () =>
      api.listProducts(isStaff, matchedPro ? matchedPro.id : initialProQuery ? Number(initialProQuery) : undefined),
  });

  const { data: reservationsData } = useQuery({
    queryKey: ['reservations'],
    queryFn: api.listReservations,
  });

  const createApptMutation = useMutation({
    mutationFn: api.createAppointment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      setServiceId('');
      setProfessionalId('');
      setSelectedDate('');
      setSelectedTime('');
      setNotes('');
      setBookError(null);
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      setTab('agenda');
    },
    onError: (err: Error) => setBookError(err.message),
  });

  const updateApptMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: Appointment['status'] }) =>
      api.updateAppointment(id, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['appointments'] }),
  });

  const createServiceMutation = useMutation({
    mutationFn: api.createService,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      setSvcName('');
    },
  });

  const toggleServiceMutation = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      api.updateService(id, { active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['services'] }),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ id, role }: { id: number; role: User['role'] }) =>
      api.updateUserRole(id, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['professionals'] });
    },
  });

  const createUserMutation = useMutation({
    mutationFn: api.createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['professionals'] });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPhone('');
      setNewUserPass('');
      setNewUserError(null);
    },
    onError: (err: Error) => setNewUserError(err.message),
  });

  const deleteUserMutation = useMutation({
    mutationFn: api.deleteUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['professionals'] });
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: api.updateMe,
    onSuccess: (data) => {
      queryClient.setQueryData(['me'], { user: data.user });
      queryClient.invalidateQueries({ queryKey: ['professionals'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setProfileError(null);
      setProfileSaved(true);
    },
    onError: (err: Error) => setProfileError(err.message),
  });

  const updateUserPhoneMutation = useMutation({
    mutationFn: ({ id, phone }: { id: number; phone: string }) => api.updateUser(id, { phone }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['professionals'] });
    },
  });

  const createAvailabilityMutation = useMutation({
    mutationFn: api.createAvailability,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['availability'] }),
  });

  const deleteAvailabilityMutation = useMutation({
    mutationFn: api.deleteAvailability,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['availability'] }),
  });

  const createProductMutation = useMutation({
    mutationFn: api.createProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setProdName('');
    },
  });

  const reserveProductMutation = useMutation({
    mutationFn: api.reserveProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
    },
  });

  const updateReservationMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'reserved' | 'paid' | 'cancelled' }) =>
      api.updateReservation(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
    },
  });

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <img src="/logo.jpg" alt="Mãos de Seda" className="topbar-logo" />
          <strong>Mãos de Seda</strong>
        </div>
        <div className="topbar-user">
          <span>Olá, {user.name}</span>
          <button type="button" onClick={onLogout}>
            Sair
          </button>
        </div>
      </header>

      <main className="dashboard">
        <div className="hero-banner">
          <img src="/hero-banner.jpg" alt="Estúdio Mãos de Seda" />
        </div>

        {user.role === 'client' && !matchedPro ? (
          <section className="panel">
            <h2>Escolha sua manicure</h2>
            <p className="muted">Selecione a profissional para ver horários disponíveis e produtos:</p>
            <div className="list">
              {profsData?.professionals.map((p) => (
                <article key={p.id} className="list-item">
                  <div>
                    <strong>{p.name}</strong>
                    <div className="muted">/{p.slug || slugify(p.name)}</div>
                  </div>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      window.location.href = `/${p.slug || slugify(p.name)}`;
                    }}
                  >
                    Selecionar
                  </button>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <>
        <nav className="nav-tabs">
          <button type="button" className={tab === 'agenda' ? 'active' : ''} onClick={() => setTab('agenda')}>
            Agenda
          </button>
          <button type="button" className={tab === 'book' ? 'active' : ''} onClick={() => setTab('book')}>
            Novo Agendamento
          </button>
          <button type="button" className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}>
            Produtos
          </button>
          {isStaff && (
            <button type="button" className={tab === 'availability' ? 'active' : ''} onClick={() => setTab('availability')}>
              Disponibilidade
            </button>
          )}
          {isStaff && (
            <button type="button" className={tab === 'services' ? 'active' : ''} onClick={() => setTab('services')}>
              Serviços
            </button>
          )}
          {isStaff && (
            <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => { setTab('profile'); setProfileSaved(false); }}>
              Meu Perfil
            </button>
          )}
          {user.role === 'admin' && (
            <button type="button" className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')}>
              Equipe & Usuários
            </button>
          )}
        </nav>

        {tab === 'agenda' && (
          <section className="panel">
            <h2>Agendamentos</h2>
            {user.role === 'professional' && (
              <div className="link-box">
                <div>
                  <strong>Seu link direto de agendamento:</strong>{' '}
                  <code>{`${window.location.origin}/${user.slug || slugify(user.name)}`}</code>
                </div>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/${user.slug || slugify(user.name)}`)}
                >
                  Copiar link
                </button>
              </div>
            )}
            {user.role === 'admin' && (profsData?.professionals || []).length > 0 && (
              <div className="list" style={{ marginBottom: '1rem' }}>
                {profsData?.professionals.map((p) => (
                  <div key={p.id} className="link-box" style={{ marginBottom: 0 }}>
                    <div>
                      <strong>Link de {p.name}:</strong>{' '}
                      <code>{`${window.location.origin}/${p.slug || slugify(p.name)}`}</code>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/${p.slug || slugify(p.name)}`)}
                    >
                      Copiar link
                    </button>
                  </div>
                ))}
              </div>
            )}
            {(apptsData?.appointments || []).length === 0 ? (
              <p className="muted">Nenhum agendamento encontrado.</p>
            ) : (
              <div className="list">
                {apptsData?.appointments.map((appt) => (
                  <article key={appt.id} className="list-item">
                    <div>
                      <strong>{appt.serviceName}</strong> — {formatPrice(appt.servicePriceCents)}
                      <div className="muted">
                        {formatDateTime(appt.startsAt)} · Cliente: {appt.clientName}
                      </div>
                      {appt.notes && <div className="muted">Obs.: {appt.notes}</div>}
                    </div>
                    <div className="actions">
                      <span className={`badge badge-${appt.status}`}>{STATUS_LABELS[appt.status]}</span>
                      {isStaff && appt.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updateApptMutation.mutate({ id: appt.id, status: 'confirmed' })}
                        >
                          Confirmar
                        </button>
                      )}
                      {isStaff && appt.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => updateApptMutation.mutate({ id: appt.id, status: 'completed' })}
                        >
                          Concluir
                        </button>
                      )}
                      {appt.status !== 'cancelled' && appt.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => updateApptMutation.mutate({ id: appt.id, status: 'cancelled' })}
                        >
                          Cancelar
                        </button>
                      )}
                      <a
                        href={buildWhatsAppUrl(appt, isStaff)}
                        target="_blank"
                        rel="noreferrer"
                        className="whatsapp-link"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'book' && (
          <section className="panel">
            <h2>Novo Agendamento</h2>
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                setBookError(null);
                createApptMutation.mutate({
                  serviceId: Number(serviceId),
                  professionalId: Number(effectiveProId),
                  startsAt: `${selectedDate}T${selectedTime}:00.000Z`,
                  notes: notes || undefined,
                });
              }}
            >
              <label>
                Manicure / Profissional
                <select value={effectiveProId} onChange={(e) => setProfessionalId(e.target.value)} required>
                  {!hasProTarget && <option value="">Selecione...</option>}
                  {profsData?.professionals
                    .filter((p) => !matchedPro || p.id === matchedPro.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Serviço / Produto
                <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
                  <option value="">Selecione...</option>
                  {servicesData?.services
                    .filter((s) => s.active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.durationMinutes} min · {formatPrice(s.priceCents)})
                      </option>
                    ))}
                </select>
              </label>

              {effectiveProId && serviceId && (
                <div>
                  <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>
                    Escolha o dia (verde = horários livres, vermelho = indisponível)
                  </span>
                  <MonthCalendar
                    daysMap={slotsData?.days || {}}
                    selectedDate={selectedDate}
                    onSelectDate={(dateStr) => {
                      setSelectedDate(dateStr);
                      setSelectedTime('');
                    }}
                    onMonthChange={(m) => {
                      setCalendarMonth(m);
                      setSelectedDate('');
                      setSelectedTime('');
                    }}
                  />
                </div>
              )}

              {selectedDate && (() => {
                const daySlots = slotsData?.days?.[selectedDate] || [];
                const morning = daySlots.filter((t) => t < '12:00');
                const afternoon = daySlots.filter((t) => t >= '12:00' && t < '18:00');
                const evening = daySlots.filter((t) => t >= '18:00');
                const groups = [
                  { label: 'Manhã', items: morning },
                  { label: 'Tarde', items: afternoon },
                  { label: 'Noite', items: evening },
                ].filter((g) => g.items.length > 0);

                return (
                  <div className="slots-container">
                    <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>
                      Horários disponíveis em {selectedDate.split('-').reverse().join('/')}:
                    </span>
                    {groups.length === 0 ? (
                      <p className="muted">Nenhum horário livre neste dia.</p>
                    ) : (
                      groups.map((g) => (
                        <div key={g.label} className="slot-group">
                          <div className="slot-group-label">{g.label}</div>
                          <div className="slot-chips">
                            {g.items.map((t) => (
                              <button
                                key={t}
                                type="button"
                                className={`slot-chip ${selectedTime === t ? 'slot-chip-active' : ''}`}
                                onClick={() => setSelectedTime(t)}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                );
              })()}

              <label>
                Observações
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Cor de esmalte, alergias..."
                />
              </label>

              {bookError && <p className="error" role="alert">{bookError}</p>}

              <button
                type="submit"
                className="primary"
                disabled={createApptMutation.isPending || !selectedDate || !selectedTime}
              >
                {createApptMutation.isPending ? 'Agendando...' : 'Confirmar Agendamento'}
              </button>
            </form>
          </section>
        )}

        {tab === 'products' && (
          <section className="panel">
            <h2>Produtos (Reserva para pagar no salão)</h2>
            {isStaff && (
              <form
                className="form inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  createProductMutation.mutate({
                    name: prodName,
                    description: prodDesc || undefined,
                    imageUrl: prodImage || undefined,
                    priceCents: Math.round(Number(prodPrice) * 100),
                    stock: Number(prodStock),
                    professionalId: prodProfId ? Number(prodProfId) : undefined,
                  });
                  setProdDesc('');
                  setProdImage('');
                }}
              >
                <input
                  type="text"
                  placeholder="Nome do produto (ex.: Esmalte)"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="Descrição / informações"
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                />
                <input
                  type="url"
                  placeholder="URL da foto (https://...)"
                  value={prodImage}
                  onChange={(e) => setProdImage(e.target.value)}
                />
                <label>
                  Preço (R$)
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Preço (R$)"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    min={0}
                    required
                  />
                </label>
                <label>
                  Estoque
                  <input
                    type="number"
                    placeholder="Estoque"
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    min={0}
                    required
                  />
                </label>
                {user.role === 'admin' && (
                  <label>
                    Profissional
                    <select value={prodProfId} onChange={(e) => setProdProfId(e.target.value)}>
                      <option value="">Eu mesmo(a)</option>
                      {profsData?.professionals.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="submit" className="primary">
                  Cadastrar Produto
                </button>
              </form>
            )}

            <div className="list">
              {productsData?.products.map((p) => (
                <article key={p.id} className="list-item">
                  <div className="item-with-thumb">
                    {p.imageUrl && <img src={p.imageUrl} alt={p.name} className="item-thumb" />}
                    <div>
                      <strong>{p.name}</strong> — {formatPrice(p.priceCents)}
                      {p.description && <div className="muted">{p.description}</div>}
                      <div className="muted">Estoque disponível: {p.stock}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={p.stock <= 0 || reserveProductMutation.isPending}
                    onClick={() => reserveProductMutation.mutate({ productId: p.id, quantity: 1 })}
                  >
                    {p.stock > 0 ? 'Reservar (pagar no salão)' : 'Esgotado'}
                  </button>
                </article>
              ))}
            </div>

            <h3 style={{ marginTop: '1.5rem' }}>Minhas Reservas / Pedidos</h3>
            <p className="muted">Pagamento no salão ou via Pix (chave: <strong>contato@maosdeseda.com</strong>).</p>
            <div className="list">
              {reservationsData?.reservations.map((r) => (
                <article key={r.id} className="list-item">
                  <div>
                    <strong>{r.productName}</strong> (x{r.quantity}) — {formatPrice(r.totalCents)}
                    <div className="muted">Cliente: {r.clientName} · Status: {r.status}</div>
                  </div>
                  <div className="actions">
                    {isStaff && r.status === 'reserved' && (
                      <button
                        type="button"
                        onClick={() => updateReservationMutation.mutate({ id: r.id, status: 'paid' })}
                      >
                        Marcar como Pago
                      </button>
                    )}
                    {r.status === 'reserved' && (
                      <button
                        type="button"
                        onClick={() => updateReservationMutation.mutate({ id: r.id, status: 'cancelled' })}
                      >
                        Cancelar
                      </button>
                    )}
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Olá! Sobre a reserva do produto ${r.productName} (x${r.quantity}) no Mãos de Seda — ${formatPrice(r.totalCents)}.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="whatsapp-link"
                    >
                      WhatsApp
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === 'availability' && isStaff && (
          <section className="panel">
            <h2>Horários Disponíveis</h2>
            <p className="muted">
              {(availabilityData?.rules || []).length === 0
                ? 'Agenda livre: sem regras cadastradas, clientes podem agendar em qualquer horário.'
                : 'Regras ativas: clientes só podem agendar dentro das faixas disponíveis abaixo.'}
            </p>
            <form
              className="form inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                createAvailabilityMutation.mutate({
                  professionalId: user.role === 'admin' ? Number(availProfId) : undefined,
                  dayOfWeek: ruleType === 'weekly' ? Number(dayOfWeek) : null,
                  specificDate: ruleType === 'date' ? specificDate : null,
                  startTime,
                  endTime,
                  isAvailable,
                });
              }}
            >
              {user.role === 'admin' && (
                <select value={availProfId} onChange={(e) => setAvailProfId(e.target.value)}>
                  <option value={String(user.id)}>Minha agenda ({user.name})</option>
                  {profsData?.professionals
                    .filter((p) => p.id !== user.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              )}
              <select value={ruleType} onChange={(e) => setRuleType(e.target.value as 'weekly' | 'date')}>
                <option value="weekly">Dia da semana</option>
                <option value="date">Data específica</option>
              </select>
              {ruleType === 'weekly' ? (
                <select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)}>
                  <option value="0">Domingo</option>
                  <option value="1">Segunda-feira</option>
                  <option value="2">Terça-feira</option>
                  <option value="3">Quarta-feira</option>
                  <option value="4">Quinta-feira</option>
                  <option value="5">Sexta-feira</option>
                  <option value="6">Sábado</option>
                </select>
              ) : (
                <input
                  type="date"
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  required
                />
              )}
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
              <select
                value={isAvailable ? 'true' : 'false'}
                onChange={(e) => setIsAvailable(e.target.value === 'true')}
              >
                <option value="true">Disponível</option>
                <option value="false">Bloqueado</option>
              </select>
              <button type="submit" className="primary">
                Adicionar
              </button>
            </form>

            <div className="list">
              {availabilityData?.rules.map((r) => (
                <article key={r.id} className="list-item">
                  <div>
                    <strong>
                      {r.specificDate
                        ? `Data: ${r.specificDate}`
                        : ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][r.dayOfWeek ?? 0]}
                    </strong>{' '}
                    · {r.startTime} às {r.endTime} ({r.isAvailable ? 'Disponível' : 'Bloqueado'})
                  </div>
                  <button type="button" onClick={() => deleteAvailabilityMutation.mutate(r.id)}>
                    Remover
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === 'services' && isStaff && (
          <section className="panel">
            <h2>Serviços e Produtos</h2>
            <form
              className="form inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                createServiceMutation.mutate({
                  name: svcName,
                  description: svcDesc || undefined,
                  imageUrl: svcImage || undefined,
                  durationMinutes: Number(svcDuration),
                  priceCents: Math.round(Number(svcPrice) * 100),
                  isPackage: svcIsPackage,
                });
                setSvcDesc('');
                setSvcImage('');
              }}
            >
              <input
                type="text"
                placeholder="Nome do serviço ou pacote (ex.: Pé + Mão)"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                required
              />
              <input
                type="text"
                placeholder="Descrição do serviço"
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
              />
              <input
                type="url"
                placeholder="URL da foto (https://...)"
                value={svcImage}
                onChange={(e) => setSvcImage(e.target.value)}
              />
              <label>
                Duração (min)
                <input
                  type="number"
                  placeholder="Minutos"
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                  min={15}
                  required
                />
              </label>
              <label>
                Valor (R$)
                <input
                  type="number"
                  step="0.01"
                  placeholder="Valor (R$)"
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  min={0}
                  required
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexDirection: 'row' }}>
                <input
                  type="checkbox"
                  checked={svcIsPackage}
                  onChange={(e) => setSvcIsPackage(e.target.checked)}
                />
                Pacote / Combo
              </label>
              <button type="submit" className="primary">
                Adicionar
              </button>
            </form>

            <div className="list">
              {servicesData?.services.map((s) => (
                <article key={s.id} className="list-item">
                  <div className="item-with-thumb">
                    {s.imageUrl && <img src={s.imageUrl} alt={s.name} className="item-thumb" />}
                    <div>
                      <strong>{s.name}</strong> {s.isPackage && <span className="badge badge-confirmed">Pacote</span>} —{' '}
                      {formatPrice(s.priceCents)} ({s.durationMinutes} min)
                      {s.description && <div className="muted">{s.description}</div>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleServiceMutation.mutate({ id: s.id, active: !s.active })}
                  >
                    {s.active ? 'Desativar' : 'Ativar'}
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === 'profile' && isStaff && (
          <section className="panel">
            <h2>Meu Perfil</h2>
            <p className="muted">Seu WhatsApp é usado quando clientes clicam para enviar confirmação de agendamento.</p>
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                setProfileSaved(false);
                updateProfileMutation.mutate({ name: profileName, phone: profilePhone || null, slug: profileSlug || null });
              }}
            >
              <label>
                Nome de exibição
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  required
                />
              </label>
              <label>
                WhatsApp / Telefone (com DDD)
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(formatBrPhone(e.target.value))}
                  placeholder="(11) 99999-9999"
                  pattern="[0-9()\s\-]{10,16}"
                  title="Informe DDD + número (10 ou 11 dígitos)"
                />
              </label>
              <label>
                Seu link personalizado ({window.location.origin}/...)
                <input
                  type="text"
                  value={profileSlug}
                  onChange={(e) => setProfileSlug(slugify(e.target.value))}
                  placeholder="ex: camila-manicure"
                />
              </label>
              {profileError && <p className="error" role="alert">{profileError}</p>}
              {profileSaved && <p style={{ color: '#065f46', margin: 0 }}>Perfil atualizado com sucesso!</p>}
              <button type="submit" className="primary" disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending ? 'Salvando...' : 'Salvar Perfil'}
              </button>
            </form>
          </section>
        )}

        {tab === 'admin' && user.role === 'admin' && (
          <section className="panel">
            <h2>Administração de Usuários</h2>
            <form
              className="form inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                setNewUserError(null);
                createUserMutation.mutate({
                  name: newUserName,
                  email: newUserEmail,
                  phone: newUserPhone || undefined,
                  password: newUserPass,
                  role: newUserRole,
                });
              }}
            >
              <input
                type="text"
                placeholder="Nome completo"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                required
              />
              <input
                type="email"
                placeholder="E-mail"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                required
              />
              <input
                type="tel"
                placeholder="(11) 99999-9999"
                value={newUserPhone}
                onChange={(e) => setNewUserPhone(formatBrPhone(e.target.value))}
              />
              <input
                type="password"
                placeholder="Senha (mín. 8)"
                value={newUserPass}
                onChange={(e) => setNewUserPass(e.target.value)}
                minLength={8}
                required
              />
              <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value as User['role'])}>
                <option value="professional">Manicure / Profissional</option>
                <option value="admin">Admin</option>
                <option value="client">Cliente</option>
              </select>
              <button type="submit" className="primary" disabled={createUserMutation.isPending}>
                Cadastrar Membro
              </button>
            </form>
            {newUserError && <p className="error" role="alert">{newUserError}</p>}
            <div className="list">
              {usersData?.users.map((u) => (
                <article key={u.id} className="list-item">
                  <div>
                    <strong>{u.name}</strong> ({u.email})
                    <div className="muted">WhatsApp: {u.phone || 'Não informado'}</div>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      onClick={() => {
                        const nextPhone = window.prompt(`WhatsApp de ${u.name} (com DDD):`, u.phone || '');
                        if (nextPhone !== null) {
                          updateUserPhoneMutation.mutate({ id: u.id, phone: nextPhone });
                        }
                      }}
                    >
                      Editar WhatsApp
                    </button>
                    <select
                      value={u.role}
                      onChange={(e) =>
                        updateRoleMutation.mutate({ id: u.id, role: e.target.value as User['role'] })
                      }
                    >
                      <option value="client">Cliente</option>
                      <option value="professional">Manicure / Profissional</option>
                      <option value="admin">Admin</option>
                    </select>
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => deleteUserMutation.mutate(u.id)}
                        disabled={deleteUserMutation.isPending}
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
          </>
        )}
      </main>
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    retry: false,
  });

  const logoutMutation = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      queryClient.setQueryData(['me'], null);
    },
  });

  if (isLoading) {
    return (
      <main className="auth-container">
        <p>Carregando...</p>
      </main>
    );
  }

  const user = data?.user;

  if (!user) {
    return (
      <AuthScreen
        onSuccess={(loggedUser) => {
          queryClient.setQueryData(['me'], { user: loggedUser });
        }}
      />
    );
  }

  return <Dashboard user={user} onLogout={() => logoutMutation.mutate()} />;
}

export default App;
