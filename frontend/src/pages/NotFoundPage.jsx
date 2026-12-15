import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return <main className="page-container not-found"><h1>Page not found</h1><p>The page you requested does not exist.</p><Link className="primary-button" to="/">Return home</Link></main>;
}
