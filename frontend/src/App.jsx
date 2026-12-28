import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './Layout'
import Planner from './Planner'
import ReviewPage from './ReviewPage'
import { HowItWorks, NotFound, Practice, Stress } from './pages'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Planner />} />
          <Route path="review" element={<ReviewPage />} />
          <Route path="stress" element={<Stress />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="practice" element={<Practice />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}