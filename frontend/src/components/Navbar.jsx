import LoggedInNav from "./LoggedInNav";
import LoggedOutNav from "./LoggedOutNav";

export default function Navbar( {user_info} ) {
  return (
    user_info ? <LoggedInNav user_info={user_info} /> : <LoggedOutNav />
  )

}