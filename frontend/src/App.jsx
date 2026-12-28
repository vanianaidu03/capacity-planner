import { BrowserRouter, Route, Routes } from 'react-router-dom'
import HowItWorks from './HowItWorks'
import Layout from './Layout'
import { NotFound } from './pages'
import Planner from './Planner'
import PracticePage from './PracticePage'
import ReviewPage from './ReviewPage'
import StressPage from './StressPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Planner />} />
          <Route path="review" element={<ReviewPage />} />
          <Route path="stress" element={<StressPage />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="practice" element={<PracticePage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}