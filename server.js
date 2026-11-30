const express = require("express");
const app = express();

app.use(express.urlencoded({ extended: true })); 
app.use(express.static("views"));            

app.post("/connexion", (req, res) => {
  const { username, password } = req.body;
  // TODO: check the user in the database
  res.send(`Bonjour ${username} !`);
});

app.post("/inscription", (req, res) => {
  const { username, email, password, confirmPassword } = req.body;

  if (password !== confirmPassword) {
    return res.send("Les mots de passe ne correspondent pas.");
  }

  // TODO: hash the password and save the user in the database
  res.send(`Compte créé pour ${username} !`);
});

app.listen(3000, () => console.log("http://localhost:3000"));