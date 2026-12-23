import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Bath, BedDouble, CalendarDays, Check,
  Compass, Heart, Home, Map, MapPin, Menu, Plus, Search, SlidersHorizontal,
  Star, Users, X,
} from 'lucide-react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL
  || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api')
const formatPrice = (price, country = '') =>
  country === 'India'
    ? `₹${Number(price).toLocaleString('en-IN')}`
    : `$${Number(price).toLocaleString('en-US')}`

function getCoordinates(mapLocation) {
  let value = String(mapLocation || '').trim()
  try {
    value = decodeURIComponent(value)
  } catch {
    return null
  }

  const coordinatePair = (text) => {
    const match = text.match(/(-?\d{1,2}(?:\.\d+)?)[,\s]+(-?\d{1,3}(?:\.\d+)?)/)
    if (!match) return null
    const [lat, lng] = match.slice(1).map(Number)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
    return { lat, lng }
  }

  const embeddedCoordinates = value.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
    || value.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
  if (embeddedCoordinates) {
    const [lat, lng] = embeddedCoordinates.slice(1).map(Number)
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }
  }

  try {
    const url = new URL(value)
    const queryCoordinates = url.searchParams.get('q')
      || url.searchParams.get('query')
      || url.searchParams.get('ll')
      || url.searchParams.get('center')
    if (queryCoordinates) return coordinatePair(queryCoordinates)
  } catch {
    return coordinatePair(value)
  }

  return coordinatePair(value)
}

const categories = [
  { name: 'All stays', icon: Home },
  { name: 'Design', icon: Compass },
  { name: 'Cabins', icon: Home },
  { name: 'Beachfront', icon: MapPin },
  { name: 'Amazing views', icon: Compass },
  { name: 'Treehouses', icon: Home },
  { name: 'Countryside', icon: Map },
  { name: 'Desert', icon: Compass },
]

const makePinIcon = (price, country) => L.divIcon({
  className: 'map-pin-wrap',
  html: `<div class="map-pin">${formatPrice(price, country)}</div>`,
  iconSize: [54, 38],
  iconAnchor: [27, 38],
})

async function request(path, { token, ...options } = {}) {
  const isFormData = options.body instanceof FormData
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'Something went wrong. Please try again.')
    error.status = response.status
    throw error
  }
  return data
}

function MapBounds({ listings }) {
  const map = useMap()
  useEffect(() => {
    const points = listings
      .filter((listing) => listing.coordinates?.lat && listing.coordinates?.lng)
      .map((listing) => [listing.coordinates.lat, listing.coordinates.lng])
    if (points.length > 1) map.fitBounds(points, { padding: [40, 40], maxZoom: 7 })
    else if (points.length === 1) map.setView(points[0], 9)
  }, [listings, map])
  return null
}

function StayMap({ listings, onSelect }) {
  return (
    <MapContainer center={[39.5, -98.35]} zoom={4} scrollWheelZoom={false} className="stay-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapBounds listings={listings} />
      {listings.filter((stay) => stay.coordinates?.lat && stay.coordinates?.lng).map((stay) => (
        <Marker
          key={stay._id}
          position={[stay.coordinates.lat, stay.coordinates.lng]}
          icon={makePinIcon(stay.price, stay.country)}
          eventHandlers={{ click: () => onSelect(stay) }}
        >
          <Popup>
            <strong>{stay.title}</strong><br />{formatPrice(stay.price, stay.country)} / night
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  )
}

function App() {
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState('')
  const [activeCategory, setActiveCategory] = useState('All stays')
  const [searchText, setSearchText] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [guests, setGuests] = useState('')
  const [showMap, setShowMap] = useState(false)
  const [selectedStay, setSelectedStay] = useState(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [authError, setAuthError] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' })
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sapphire-session')) } catch { return null }
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const [page, setPage] = useState('explore')
  const [notice, setNotice] = useState('')
  const [bookingBusy, setBookingBusy] = useState(false)
  const [hostListings, setHostListings] = useState([])
  const [hostFormOpen, setHostFormOpen] = useState(false)
  const [hostFormError, setHostFormError] = useState('')

  const loadListings = useCallback(async () => {
    const params = new URLSearchParams()
    if (searchText) params.set('search', searchText)
    if (activeCategory !== 'All stays') params.set('category', activeCategory)
    if (guests) params.set('guests', guests)
    try {
      const { listings: result } = await request(`/listings?${params}`)
      setListings(result)
      setApiError('')
    } catch (error) {
      setApiError(error.message)
    } finally {
      setLoading(false)
    }
  }, [activeCategory, guests, searchText])

  useEffect(() => { loadListings() }, [loadListings])

  const visibleListings = listings

  const search = (event) => {
    event.preventDefault()
    const nextSearch = searchInput.trim()
    if (nextSearch !== searchText) setLoading(true)
    setSearchText(nextSearch)
  }

  const openAuth = (mode = 'login') => {
    setAuthMode(mode)
    setAuthError('')
    setAuthOpen(true)
    setMenuOpen(false)
  }

  const submitAuth = async (event) => {
    event.preventDefault()
    setAuthBusy(true)
    setAuthError('')
    try {
      const result = await request(`/auth/${authMode}`, {
        method: 'POST',
        body: JSON.stringify(authForm),
      })
      setSession(result)
      localStorage.setItem('sapphire-session', JSON.stringify(result))
      setAuthOpen(false)
      setAuthForm({ name: '', email: '', password: '' })
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthBusy(false)
    }
  }

  const signOut = () => {
    localStorage.removeItem('sapphire-session')
    setSession(null)
    setMenuOpen(false)
    setPage('explore')
    setNotice('You have been signed out.')
  }

  const goTo = async (destination) => {
    setMenuOpen(false)
    if (!session) return openAuth()
    setPage(destination)
    setNotice('')
    if (destination === 'hosting') {
      try {
        const { listings: result } = await request('/listings/mine', { token: session.token })
        setHostListings(result)
      } catch (error) {
        setNotice(error.message)
      }
    }
  }

  const createBooking = async (stay, dates) => {
    if (!session) return openAuth()
    setBookingBusy(true)
    setNotice('')
    try {
      await request('/bookings', {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ listingId: stay._id, ...dates }),
      })
      setSelectedStay(null)
      setNotice('Your stay is confirmed. Find it anytime under Trips.')
    } catch (error) {
      if (error.status === 401) {
        localStorage.removeItem('sapphire-session')
        setSession(null)
        setAuthMode('login')
        setAuthError(error.message)
        setAuthOpen(true)
        return
      }
      throw error
    } finally {
      setBookingBusy(false)
    }
  }

  const createListing = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const coordinates = getCoordinates(form.get('coordinates'))
    if (!coordinates) {
      setHostFormError('Could not read coordinates from that link. Paste a full Google Maps link or latitude, longitude.')
      return
    }
    form.set('coordinates', JSON.stringify(coordinates))
    setHostFormError('')
    try {
      const { listing } = await request('/listings', {
        method: 'POST',
        token: session.token,
        body: form,
      })
      setHostListings((current) => [listing, ...current])
      setHostFormOpen(false)
      setHostFormError('')
      setNotice('Your new stay is live.')
      setLoading(true)
      loadListings()
    } catch (error) {
      setHostFormError(error.message)
    }
  }

  const deleteListing = async (id) => {
    if (!window.confirm('Remove this listing? This cannot be undone.')) return
    try {
      await request(`/listings/${id}`, { method: 'DELETE', token: session.token })
      setHostListings((current) => current.filter((listing) => listing._id !== id))
      loadListings()
    } catch (error) {
      setNotice(error.message)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => { setPage('explore'); window.scrollTo(0, 0) }} aria-label="Sapphire Stays home">
          <span className="brand-mark"><Home size={17} strokeWidth={2.7} /></span>
          <span>sapphire<span className="brand-light">stays</span></span>
        </button>
        <form className="search-pill" onSubmit={search}>
          <label>
            <span>Where</span>
            <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search destinations" />
          </label>
          <span className="search-divider" />
          <label className="guest-search">
            <span>Who</span>
            <select value={guests} onChange={(event) => {
              if (event.target.value !== guests) setLoading(true)
              setGuests(event.target.value)
            }}>
              <option value="">Add guests</option>
              {[1, 2, 3, 4, 5, 6, 8].map((number) => <option key={number} value={number}>{number} guests</option>)}
            </select>
          </label>
          <button className="search-submit" type="submit" aria-label="Search"><Search size={17} /></button>
        </form>
        <div className="top-actions">
          <button className="host-link" onClick={() => goTo('hosting')}>Become a host</button>
          <div className="menu-anchor">
            <button className="account-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Account menu">
              <Menu size={19} /><span className="avatar">{session?.user?.name?.[0]?.toUpperCase() || 'G'}</span>
            </button>
            {menuOpen && <div className="account-menu">
              {session ? <>
                <div className="menu-identity"><strong>{session.user.name}</strong><span>{session.user.email}</span></div>
                <button onClick={() => goTo('trips')}>Your trips</button>
                <button onClick={() => goTo('hosting')}>Your hosting</button>
                <button onClick={signOut}>Log out</button>
              </> : <>
                <button className="menu-strong" onClick={() => openAuth('register')}>Sign up</button>
                <button onClick={() => openAuth('login')}>Log in</button>
              </>}
            </div>}
          </div>
        </div>
      </header>

      <main>
        {page === 'explore' && <>
          <div className="category-row">
            <div className="category-scroll">
              {categories.map(({ name, icon: Icon }) => (
                <button
                  className={`category-item ${activeCategory === name ? 'active' : ''}`}
                  key={name}
                  onClick={() => {
                    if (name !== activeCategory) setLoading(true)
                    setActiveCategory(name)
                  }}
                >
                  <Icon size={22} strokeWidth={1.6} />
                  <span>{name}</span>
                </button>
              ))}
            </div>
            <button className="filter-button" onClick={() => setShowMap(!showMap)}><SlidersHorizontal size={15} /> Filters</button>
          </div>

          <section className="intro-banner">
            <div className="intro-copy">
              <div className="eyebrow"><span /> THE ART OF GETTING AWAY</div>
              <h1>Somewhere<br /><em>worth slowing down.</em></h1>
              <p>Thoughtful stays for the days you want to remember.</p>
            </div>
            <div className="intro-note">
              <span className="note-line" />
              <span>Find your kind of<br />elsewhere.</span>
              <ArrowRight size={17} />
            </div>
            <div className="banner-grain" />
          </section>

          {notice && <div className="notice-bar"><Check size={16} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}

          <div className="section-heading">
            <div>
              <span className="section-kicker">A LITTLE INSPIRATION</span>
              <h2>{searchText ? `Stays near “${searchText}”` : activeCategory === 'All stays' ? 'Places worth the trip' : `${activeCategory} stays`}</h2>
            </div>
            <div className="result-tools">
              <span>{loading ? 'Finding stays…' : `${visibleListings.length} beautiful ${visibleListings.length === 1 ? 'stay' : 'stays'}`}</span>
              <button className={`map-toggle ${showMap ? 'selected' : ''}`} onClick={() => setShowMap(!showMap)}>
                {showMap ? 'Hide map' : 'Show map'} <Map size={16} />
              </button>
            </div>
          </div>

          {apiError ? <div className="empty-state error-state">
            <div className="empty-icon"><Compass size={23} /></div>
            <h3>We couldn’t reach the stays</h3>
            <p>{apiError}. Start the API and MongoDB, then try again.</p>
            <button className="dark-button" onClick={() => { setLoading(true); loadListings() }}>Try again</button>
          </div> : <div className={`explore-layout ${showMap ? 'with-map' : ''}`}>
            <div className="listing-grid">
              {loading ? Array.from({ length: 8 }, (_, index) => <div className="stay-skeleton" key={index}><div /><span /><span /></div>) :
                visibleListings.map((stay, index) => <StayCard key={stay._id} stay={stay} index={index} onClick={() => setSelectedStay(stay)} />)}
              {!loading && !visibleListings.length && <div className="empty-state">
                <div className="empty-icon"><Search size={22} /></div>
                <h3>No stays found just yet</h3>
                <p>Try a different destination or explore all the places we love.</p>
                <button className="text-button" onClick={() => {
                  setLoading(true)
                  setSearchInput('')
                  setSearchText('')
                  setActiveCategory('All stays')
                  setGuests('')
                }}>Clear filters</button>
              </div>}
            </div>
            {showMap && <div className="map-panel"><StayMap listings={visibleListings} onSelect={setSelectedStay} /></div>}
          </div>}
        </>}

        {page === 'trips' && <TripsPage session={session} onBack={() => setPage('explore')} setNotice={setNotice} />}
        {page === 'hosting' && <HostingPage
          listings={hostListings}
          onBack={() => setPage('explore')}
          onAdd={() => setHostFormOpen(true)}
          onDelete={deleteListing}
          session={session}
        />}
      </main>

      <footer className="site-footer">
        <span>© 2025 Sapphire Stays</span>
        <span>Made for the places that stay with you.</span>
        <span><MapPin size={13} /> Explore somewhere new</span>
      </footer>

      {selectedStay && <StayModal
        stay={selectedStay}
        onClose={() => setSelectedStay(null)}
        onBook={createBooking}
        bookingBusy={bookingBusy}
      />}
      {authOpen && <AuthModal
        mode={authMode}
        setMode={setAuthMode}
        form={authForm}
        setForm={setAuthForm}
        error={authError}
        busy={authBusy}
        onClose={() => setAuthOpen(false)}
        onSubmit={submitAuth}
      />}
      {hostFormOpen && <Modal onClose={() => setHostFormOpen(false)} title="Share a special place">
        <form className="host-form" onSubmit={createListing}>
          <label>Give your place a name<input name="title" required maxLength="100" placeholder="A cabin above the clouds" /></label>
          <div className="form-two">
            <label>Where is it?<input name="location" required placeholder="Town, region" /></label>
            <label>Country<input name="country" required defaultValue="India" /></label>
          </div>
          <label>Tell guests about it<textarea name="description" required maxLength="3000" rows="3" placeholder="What makes this place special?" /></label>
          <div className="form-two">
            <label>Price per night (₹ or $)<input name="price" type="number" min="1" required /></label>
            <label>Guests<input name="guests" type="number" min="1" max="30" defaultValue="2" required /></label>
          </div>
          <label>Upload a photo (JPG, PNG or WebP; max 5 MB)<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
          <label>Google Maps location link<input name="coordinates" required placeholder="Paste a full map link or latitude, longitude" /></label>
          {hostFormError && <p className="form-error">{hostFormError}</p>}
          <label>Stay style<select name="category">{categories.slice(1).map((category) => <option key={category.name}>{category.name}</option>)}</select></label>
          <button className="dark-button full-button" type="submit">Publish your stay <ArrowRight size={16} /></button>
        </form>
      </Modal>}
    </div>
  )
}

function StayCard({ stay, index, onClick }) {
  const [imageIndex, setImageIndex] = useState(0)
  const photos = (stay.images?.length ? stay.images : [stay.image]).filter(Boolean)
  const image = photos[imageIndex % photos.length] || stay.image
  const showPrevious = (event) => {
    event.stopPropagation()
    setImageIndex((current) => (current - 1 + photos.length) % photos.length)
  }
  const showNext = (event) => {
    event.stopPropagation()
    setImageIndex((current) => (current + 1) % photos.length)
  }
  return <article className="stay-card" onClick={onClick} style={{ '--card-index': index }}>
    <div className="stay-photo-wrap">
      <img className="stay-photo" src={image} alt={stay.title} loading={index > 3 ? 'lazy' : 'eager'} />
      <span className="photo-tag">{stay.category || 'Sapphire pick'}</span>
      <span className="guest-favourite">Guest favourite</span>
      <button className="favorite-button" onClick={(event) => { event.stopPropagation(); event.currentTarget.classList.toggle('liked') }} aria-label="Save stay">
        <Heart size={20} />
      </button>
      {photos.length > 1 && <>
        <button className="photo-arrow photo-arrow-left" onClick={showPrevious} aria-label="Previous photo"><ArrowLeft size={14} /></button>
        <button className="photo-arrow photo-arrow-right" onClick={showNext} aria-label="Next photo"><ArrowRight size={14} /></button>
      </>}
      <span className="image-count">
        {photos.slice(0, 5).map((photo, dotIndex) => (
          <button
            key={photo}
            className={dotIndex === imageIndex ? 'active' : ''}
            onClick={(event) => {
              event.stopPropagation()
              setImageIndex(dotIndex)
            }}
            aria-label={`Show photo ${dotIndex + 1}`}
          />
        ))}
      </span>
    </div>
    <div className="stay-info">
      <div className="stay-title-row"><h3>{stay.location}</h3><span className="rating"><Star size={13} fill="currentColor" /> {Number(stay.rating || 4.9).toFixed(1)}</span></div>
      <p className="stay-title">{stay.title}</p>
      <p className="stay-meta">{stay.guests} guests <span>·</span> {stay.bedrooms} bedrooms</p>
      <div className="stay-price"><strong>{formatPrice(stay.price, stay.country)}</strong> <span>night</span><span className="price-total">· {stay.country || 'India'}</span></div>
    </div>
  </article>
}

function Modal({ onClose, title, children, wide = false }) {
  useEffect(() => {
    const closeOnEscape = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', closeOnEscape)
    document.body.classList.add('modal-open')
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.body.classList.remove('modal-open')
    }
  }, [onClose])
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className={`modal-card ${wide ? 'modal-wide' : ''}`}>
      <div className="modal-head">
        <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        <strong>{title}</strong><span />
      </div>
      {children}
    </section>
  </div>
}

function StayModal({ stay, onClose, onBook, bookingBusy }) {
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [guests, setGuests] = useState(1)
  const [error, setError] = useState('')
  const today = new Date().toISOString().slice(0, 10)
  const nights = checkIn && checkOut ? Math.max(0, Math.ceil((new Date(checkOut) - new Date(checkIn)) / 86400000)) : 0
  const submitBooking = async (event) => {
    event.preventDefault()
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setError('Choose a check-out date after check-in.')
      return
    }
    setError('')
    try {
      await onBook(stay, { checkIn, checkOut, guests })
    } catch (bookingError) {
      setError(bookingError.message)
    }
  }
  return <Modal onClose={onClose} title="" wide>
    <div className="detail-content">
      <div className="detail-main">
        <div className="detail-image"><img src={stay.image || stay.images?.[0]} alt={stay.title} /></div>
        <div className="detail-title">
          <div><span className="section-kicker">{stay.category || 'A SAPPHIRE STAY'}</span><h2>{stay.title}</h2><p><MapPin size={14} /> {stay.location}{stay.country ? `, ${stay.country}` : ''}</p></div>
          <div className="host-avatar">{stay.host?.name?.[0] || 'S'}</div>
        </div>
        <div className="detail-stats">
          <span><Users size={17} /> {stay.guests} guests</span><span><BedDouble size={17} /> {stay.bedrooms} bedrooms</span><span><Bath size={17} /> {stay.baths || 1} bath</span>
        </div>
        <p className="detail-description">{stay.description}</p>
        <div className="amenities">
          <h3>What this place offers</h3>
          {(stay.amenities?.length ? stay.amenities : ['Kitchen', 'Wifi', 'Free parking']).map((item) => <span key={item}><Check size={15} />{item}</span>)}
        </div>
      </div>
      <form className="booking-card" onSubmit={submitBooking}>
        <div className="booking-price"><strong>{formatPrice(stay.price, stay.country)}</strong><span> / night</span><div className="rating"><Star size={13} fill="currentColor" /> {Number(stay.rating || 4.9).toFixed(1)} <span>({stay.reviewCount || 0} reviews)</span></div></div>
        <div className="booking-dates">
          <label><span>CHECK-IN</span><input type="date" min={today} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required /></label>
          <label><span>CHECK-OUT</span><input type="date" min={checkIn || today} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required /></label>
        </div>
        <label className="guest-count-label"><span>GUESTS</span><select value={guests} onChange={(event) => setGuests(Number(event.target.value))}>{Array.from({ length: stay.guests || 2 }, (_, index) => index + 1).map((n) => <option key={n}>{n}</option>)}</select></label>
        {error && <p className="form-error">{error}</p>}
        <button className="book-button" type="submit" disabled={bookingBusy}>{bookingBusy ? 'Confirming…' : 'Reserve your stay'} <ArrowRight size={16} /></button>
        <p className="booking-assurance">You won’t be charged yet</p>
        {nights > 0 && <div className="booking-total"><span>{formatPrice(stay.price, stay.country)} × {nights} nights</span><strong>{formatPrice(stay.price * nights, stay.country)}</strong><span className="total-line">Total before taxes</span><strong>{formatPrice(stay.price * nights, stay.country)}</strong></div>}
      </form>
    </div>
  </Modal>
}

function AuthModal({ mode, setMode, form, setForm, error, busy, onClose, onSubmit }) {
  return <Modal onClose={onClose} title={mode === 'login' ? 'Welcome back' : 'Join Sapphire Stays'}>
    <form className="auth-form" onSubmit={onSubmit}>
      <p className="auth-subtitle">{mode === 'login' ? 'Your next favorite place is waiting.' : 'Make room for more meaningful getaways.'}</p>
      {mode === 'register' && <label>Your name<input autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>}
      <label>Email address<input type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
      <label>Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength="8" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required /></label>
      {error && <p className="form-error">{error}</p>}
      <button className="book-button" type="submit" disabled={busy}>{busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Create account'} <ArrowRight size={16} /></button>
      <p className="auth-switch">{mode === 'login' ? 'New to Sapphire?' : 'Already have an account?'} <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Sign up' : 'Log in'}</button></p>
    </form>
  </Modal>
}

function TripsPage({ session, onBack, setNotice }) {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    request('/bookings/mine', { token: session.token })
      .then(({ bookings: result }) => setBookings(result))
      .catch((error) => setNotice(error.message))
      .finally(() => setLoading(false))
  }, [session.token, setNotice])
  const cancel = async (id) => {
    try {
      await request(`/bookings/${id}/cancel`, { method: 'PATCH', token: session.token })
      setBookings((current) => current.map((booking) => booking._id === id ? { ...booking, status: 'cancelled' } : booking))
    } catch (error) { setNotice(error.message) }
  }
  return <section className="dashboard-page">
    <button className="back-link" onClick={onBack}><ArrowLeft size={16} /> Back to exploring</button>
    <span className="section-kicker">YOUR JOURNEYS</span><h1>Your trips</h1>
    <p className="dashboard-intro">The places you’re going, and the ones you’ve been.</p>
    {loading ? <p className="loading-copy">Gathering your trips…</p> : bookings.length ? <div className="dashboard-list">
      {bookings.map((booking) => <article className="booking-row" key={booking._id}>
        <img src={booking.listing?.image} alt="" /><div className="booking-row-main"><span className={`status-chip ${booking.status}`}>{booking.status}</span><h3>{booking.listing?.title || 'A Sapphire stay'}</h3><p><MapPin size={14} /> {booking.listing?.location}</p><p><CalendarDays size={14} /> {new Date(booking.checkIn).toLocaleDateString()} – {new Date(booking.checkOut).toLocaleDateString()}</p></div>
        <div className="booking-row-price"><strong>{formatPrice(booking.totalPrice, booking.listing?.country)}</strong><span>{booking.guests} guests</span>{booking.canCancel && <button className="text-button" onClick={() => cancel(booking._id)}>Cancel trip</button>}</div>
      </article>)}
    </div> : <EmptyDashboard title="Your next story starts here" detail="When you book a stay, it will find a home here." onBack={onBack} />}
  </section>
}

function HostingPage({ listings, onBack, onAdd, onDelete, session }) {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    request('/bookings/hosting', { token: session.token })
      .then(({ bookings: result }) => setBookings(result))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false))
  }, [session.token])
  return <section className="dashboard-page">
    <button className="back-link" onClick={onBack}><ArrowLeft size={16} /> Back to exploring</button>
    <span className="section-kicker">THE HOST’S JOURNAL</span><h1>Your hosting</h1>
    <p className="dashboard-intro">A thoughtful stay begins with a thoughtful host.</p>
    <div className="host-summary"><div><span>YOUR STAYS</span><strong>{listings.length}</strong></div><div><span>RESERVATIONS</span><strong>{bookings.length}</strong></div><button className="dark-button" onClick={onAdd}><Plus size={16} /> Add a stay</button></div>
    <div className="dashboard-title-row"><h2>Your listings</h2><span>{listings.length} total</span></div>
    {listings.length ? <div className="host-listings">{listings.map((listing) => <article className="host-listing" key={listing._id}><img src={listing.image} alt="" /><div><span className="section-kicker">{listing.category}</span><h3>{listing.title}</h3><p>{listing.location} · {formatPrice(listing.price, listing.country)} / night</p></div><button className="remove-button" onClick={() => onDelete(listing._id)} aria-label={`Remove ${listing.title}`}><X size={17} /></button></article>)}</div> : <EmptyDashboard title="Your hosting story starts here" detail="Share a place you love with someone new." onBack={onAdd} action="List your first stay" />}
    <div className="dashboard-title-row reservation-title"><h2>Recent reservations</h2><span>{loading ? 'Loading…' : `${bookings.length} total`}</span></div>
    {error && <p className="form-error">{error}</p>}
    {bookings.length ? <div className="reservation-list">{bookings.map((booking) => <article key={booking._id}><span className="reservation-date">{new Date(booking.checkIn).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span><div><strong>{booking.guest?.name}</strong><span>{booking.listing?.title} · {booking.guests} guests</span></div><strong>{formatPrice(booking.totalPrice, booking.listing?.country)}</strong></article>)}</div> : !error && <p className="loading-copy">Your upcoming guest stays will appear here.</p>}
  </section>
}

function EmptyDashboard({ title, detail, onBack, action = 'Explore stays' }) {
  return <div className="empty-state dashboard-empty"><div className="empty-icon"><CalendarDays size={22} /></div><h3>{title}</h3><p>{detail}</p><button className="text-button" onClick={onBack}>{action}</button></div>
}

export default App
