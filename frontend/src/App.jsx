import reactLogo from './assets/react.svg';
import viteLogo from '/vite.svg';
import './App.css';

// Phase 1: the default Vite template entry is kept as-is. No FixFlow UI,
// pages, or routing are implemented in this phase.
function App() {
  return (
    <>
      <div>
        <a href="https://vite.dev" target="_blank" rel="noreferrer">
          <img src={viteLogo} className="logo" alt="Vite logo" />
        </a>
        <a href="https://react.dev" target="_blank" rel="noreferrer">
          <img src={reactLogo} className="logo react" alt="React logo" />
        </a>
      </div>
      <h1>FixFlow</h1>
      <p className="read-the-docs">
        Phase 1 scaffold — frontend UI arrives in a later phase.
      </p>
    </>
  );
}

export default App;
