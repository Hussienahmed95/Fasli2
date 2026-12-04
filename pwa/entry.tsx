import {createRoot} from "react-dom/client";
import School from "../app/school";
createRoot(document.getElementById("root")!).render(<School presentation={location.pathname.replace(/\/$/, "") === "/demo"} />);
