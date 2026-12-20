// Keep the interactive office, technical diagrams and account tools out of the landing-page load.
if (location.pathname === '/') {
  import('./Landing.jsx')
} else {
  import('./main.jsx')
}
