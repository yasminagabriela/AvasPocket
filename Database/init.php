<?php
$pdo = new PDO('mysql:host=localhost', 'root', '');
$pdo->exec("CREATE DATABASE IF NOT EXISTS pocketbird");




require 'Database/db.php'

?>