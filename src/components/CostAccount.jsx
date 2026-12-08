import { useState } from 'react';
export default function CostAccount({ session, context = '계산·기록 저장', variant = 'inline' }) {
  const dialogMode = variant === 'dialog';
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [registeringMode, setRegistering] = useState(false), [name, setName] = useState('');
  // 공용 PC에서 로그인이 남지 않도록 기본은 끈다. 켜면 브라우저를 닫아도 갱신 토큰 쿠키가 남는다.
  const [remember, setRemember] = useState(false);
  const registering = registeringMode && session.signupAvailable !== false;
  if (session.status === 'checking') return <p role="status">로그인 상태를 확인하고 있어요…</p>;
  if (session.status === 'restore-error') return <div className="cost-account cost-card"><p role="alert">{session.error}</p><button type="button" onClick={session.retry}>로그인 상태 다시 확인</button><button type="button" onClick={() => { session.logout(); session.requireLogin(); }}>다시 로그인</button></div>;
  if (session.status === 'signed-in') return <div className="cost-account cost-card cost-account-signed-in"><span>{session.user.display_name || session.user.email}님으로 로그인됨</span><button type="button" onClick={session.logout}>로그아웃</button></div>;
  return <section className={`cost-account cost-card${dialogMode ? ' cost-account-dialog' : ''}`} aria-label={dialogMode ? '계정 로그인과 회원가입' : '원가계산 로그인'}>
    <div className={dialogMode ? 'auth-form-intro' : undefined}><strong>{dialogMode ? registering ? '처음 오셨나요?' : '만나서 반가워요' : registering ? '회원가입' : `${context}을 위해 로그인해 주세요.`}</strong><p>{dialogMode ? registering ? '계정을 만들고 5PUS를 시작해 보세요.' : '로그인하고 5PU5를 이용해보세요' : session.rememberAvailable === false ? '새로고침하거나 브라우저를 닫으면 로그아웃돼요.' : '브라우저를 닫으면 로그아웃돼요. 로그인 상태 유지를 켜면 닫아도 남아요.'}</p></div>
    {dialogMode && session.signupAvailable !== false && <div className="auth-mode-tabs" role="group" aria-label="로그인 또는 회원가입">
      <button type="button" aria-pressed={!registering} disabled={session.status === 'loading'} onClick={() => { setRegistering(false); setPassword(''); }}>로그인</button>
      <button type="button" aria-pressed={registering} disabled={session.status === 'loading'} onClick={() => { setRegistering(true); setPassword(''); }}>회원가입</button>
    </div>}
    <form onSubmit={async event => { event.preventDefault(); const secret = password; setPassword('');
      if (registering) { if (await session.signup(email, secret, name)) setRegistering(false); }
      else session.login(email, secret, remember);
    }}>
      {registering && <label>이름<input type="text" autoComplete="nickname" placeholder={dialogMode ? '이름을 입력해 주세요' : undefined} autoFocus={dialogMode} required maxLength={30} value={name} onChange={event => setName(event.target.value)} disabled={session.status === 'loading'} /></label>}
      <label>이메일<input type="email" autoComplete="username" placeholder={dialogMode ? 'name@example.com' : undefined} autoFocus={dialogMode && !registering} required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={session.status === 'loading'} /></label>
      <label>비밀번호<input type="password" autoComplete={registering ? 'new-password' : 'current-password'} placeholder={dialogMode ? registering ? '8자 이상 입력해 주세요' : '비밀번호를 입력해 주세요' : undefined} required minLength={registering ? 8 : undefined} value={password} onChange={event => setPassword(event.target.value)} disabled={session.status === 'loading'} /></label>
      {!registering && session.rememberAvailable !== false && <label className="auth-remember"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} disabled={session.status === 'loading'} />로그인 상태 유지<span>공용 PC에서는 켜지 마세요</span></label>}
      <button type="submit" disabled={session.status === 'loading'}>{session.status === 'loading' ? '처리 중…' : registering ? '가입하기' : '로그인'}</button>
    </form>
    {!dialogMode && session.signupAvailable !== false && <button type="button" className="auth-mode-switch" disabled={session.status === 'loading'} onClick={() => { setRegistering(value => !value); setPassword(''); }}>{registering ? '로그인으로 돌아가기' : '회원가입'}</button>}
    {session.signupAvailable === false && <p className="cost-card-note">지금은 가입을 받지 않아요. 기존 계정으로 로그인해 주세요.</p>}
    {session.notice && <p role="status">{session.notice}</p>}
    {session.error && <p role="alert" className="cost-field-error">{session.error}</p>}
  </section>;
}
