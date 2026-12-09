import { Routes, Route } from "react-router-dom";
import { HomePage } from "./pages/HomePage";
import { PopcastPage } from "./pages/PopcastPage";
import { CreatePage } from "./pages/CreatePage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/popcasts/:id" element={<PopcastPage />} />
      <Route path="/create" element={<CreatePage />} />
    </Routes>
  );
}
