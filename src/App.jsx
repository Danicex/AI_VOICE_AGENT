import { Routes, Route } from "react-router-dom"
import './App.css'
import { AppDataProvider } from "./Context/AppContext"
import Home from "./Home"
function App() {

  return (
    <AppDataProvider>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </AppDataProvider>
  )
}

export default App
