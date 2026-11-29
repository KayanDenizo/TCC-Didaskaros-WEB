-- atualiza um banco feito com o db.sql antigo pro modelo novo sem perder os dados
-- (se nao liga de perder os dados, e so rodar o npm run db:setup no backend)
-- uso: mysql -u root didaskaros < database/migracao-modelo-novo.sql

-- relacionamento Leciona: carga_horaria vira turma_disciplina_professor
RENAME TABLE carga_horaria TO turma_disciplina_professor;

-- relacionamento Pertence (N:N): a turma do aluno sai da tabela aluno e vai pra turma_aluno
CREATE TABLE turma_aluno (
  turma_id  INT NOT NULL,
  aluno_id  INT NOT NULL,
  PRIMARY KEY (turma_id, aluno_id),
  FOREIGN KEY (turma_id) REFERENCES turma(id) ON DELETE CASCADE,
  FOREIGN KEY (aluno_id) REFERENCES aluno(id) ON DELETE CASCADE
);
INSERT INTO turma_aluno (turma_id, aluno_id) SELECT turma_id, id FROM aluno WHERE turma_id IS NOT NULL;
ALTER TABLE aluno DROP FOREIGN KEY aluno_ibfk_2;
ALTER TABLE aluno DROP COLUMN turma_id;

-- tamanhos dos campos iguais aos do db.sql novo
ALTER TABLE escola MODIFY nome VARCHAR(100) NOT NULL, MODIFY email VARCHAR(100), MODIFY telefone VARCHAR(15);
ALTER TABLE curso MODIFY nome VARCHAR(100) NOT NULL;
ALTER TABLE professor MODIFY nome VARCHAR(100) NOT NULL, MODIFY email VARCHAR(100) NOT NULL,
  MODIFY telefone VARCHAR(15), MODIFY senha_hash VARCHAR(255), MODIFY pontuacao_cps DECIMAL(6,2) NOT NULL DEFAULT 0;
ALTER TABLE disciplina MODIFY nome VARCHAR(100) NOT NULL;
ALTER TABLE aluno MODIFY rm VARCHAR(5) NOT NULL, MODIFY nome VARCHAR(100) NOT NULL,
  MODIFY email VARCHAR(100) NOT NULL, MODIFY senha_hash VARCHAR(255);
