import { Link, NavLink } from "react-router-dom";
import { Landmark, Search } from "lucide-react";

export default function Navbar() {
  return (
    <header className="navbar">
      <Link className="brand" to="/" aria-label="Welfare Scheme Portal home">
        <span className="brand-mark"><Landmark size={22} /></span>
        <span><strong>Sarkari Yojna</strong><small>Vikaas Hum Sabka</small></span>
      </Link>
      <nav aria-label="Primary navigation">
        <NavLink end to="/">Home</NavLink>
        <NavLink to="/track"><Search size={15} /> Track Application</NavLink>
      </nav>
    </header>
  );
}
