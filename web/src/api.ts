export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  slug: string | null;
  role: 'admin' | 'professional' | 'client';
  createdAt: string;
}

export interface Service {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  durationMinutes: number;
  priceCents: number;
  isPackage: boolean;
  active: boolean;
}

export interface Appointment {
  id: number;
  clientId: number;
  professionalId: number;
  serviceId: number;
  startsAt: string;
  endsAt: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  notes: string | null;
  serviceName: string;
  servicePriceCents: number;
  serviceDurationMinutes: number;
  clientName: string;
  clientPhone: string | null;
  professionalName: string;
  professionalPhone: string | null;
}

export interface AvailabilityRule {
  id: number;
  professionalId: number;
  dayOfWeek: number | null;
  specificDate: string | null;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
}

export interface Product {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceCents: number;
  stock: number;
  active: boolean;
}

export interface ProductReservation {
  id: number;
  clientId: number;
  productId: number;
  quantity: number;
  totalCents: number;
  status: 'reserved' | 'paid' | 'cancelled';
  notes: string | null;
  productName: string;
  clientName: string;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Erro ao processar solicitação');
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('/api/auth/me'),
  login: (payload: { email: string; password: string }) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: { name: string; email: string; phone?: string; password: string }) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  listServices: (all = false) =>
    request<{ services: Service[] }>(`/api/services${all ? '?all=true' : ''}`),
  createService: (payload: {
    name: string;
    description?: string;
    imageUrl?: string;
    durationMinutes: number;
    priceCents: number;
    isPackage?: boolean;
  }) =>
    request<{ service: Service }>('/api/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateService: (id: number, payload: Partial<Service>) =>
    request<{ service: Service }>(`/api/services/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  listProfessionals: () => request<{ professionals: User[] }>('/api/users/professionals'),
  listUsers: () => request<{ users: User[] }>('/api/users'),
  createUser: (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    role: User['role'];
  }) =>
    request<{ user: User }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMe: (payload: { name?: string; phone?: string | null; slug?: string | null }) =>
    request<{ user: User }>('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateUser: (id: number, payload: { name?: string; phone?: string | null }) =>
    request<{ user: User }>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateUserRole: (id: number, role: User['role']) =>
    request<{ user: User }>(`/api/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  deleteUser: (id: number) =>
    request<{ ok: boolean }>(`/api/users/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({}),
    }),
  listAppointments: () => request<{ appointments: Appointment[] }>('/api/appointments'),
  getSlots: (professionalId: number, serviceId: number, month: string) =>
    request<{ days: Record<string, string[]> }>(
      `/api/appointments/slots?professionalId=${professionalId}&serviceId=${serviceId}&month=${month}`
    ),
  createAppointment: (payload: {
    serviceId: number;
    professionalId: number;
    startsAt: string;
    notes?: string;
  }) =>
    request<{ appointment: Appointment }>('/api/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAppointment: (id: number, payload: { status?: Appointment['status']; notes?: string }) =>
    request<{ appointment: Appointment }>(`/api/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  listAvailability: (professionalId?: number) =>
    request<{ rules: AvailabilityRule[] }>(
      `/api/availability${professionalId ? `?professionalId=${professionalId}` : ''}`
    ),
  createAvailability: (payload: {
    professionalId?: number;
    dayOfWeek?: number | null;
    specificDate?: string | null;
    startTime: string;
    endTime: string;
    isAvailable: boolean;
  }) =>
    request<{ rule: AvailabilityRule }>('/api/availability', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAvailability: (id: number) =>
    request<{ ok: boolean }>(`/api/availability/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({}),
    }),
  listProducts: (all = false, professionalId?: number) => {
    const params = new URLSearchParams();
    if (all) params.set('all', 'true');
    if (professionalId) params.set('professionalId', String(professionalId));
    const qs = params.toString();
    return request<{ products: Product[] }>(`/api/products${qs ? `?${qs}` : ''}`);
  },
  createProduct: (payload: {
    name: string;
    description?: string;
    imageUrl?: string;
    priceCents: number;
    stock: number;
    professionalId?: number;
  }) =>
    request<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listReservations: () =>
    request<{ reservations: ProductReservation[] }>('/api/products/reservations'),
  reserveProduct: (payload: { productId: number; quantity: number }) =>
    request<{ reservation: ProductReservation }>('/api/products/reservations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateReservation: (id: number, status: ProductReservation['status']) =>
    request<{ reservation: ProductReservation }>(`/api/products/reservations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
