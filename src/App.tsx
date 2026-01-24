import { Routes, Route, Navigate } from "react-router-dom"
import GlassDefs from "./components/GlassDefs.tsx"
import Dashboard from "./Dashboard.tsx"

export default function App() {
  return (
    <>
    <GlassDefs />
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  )
}
