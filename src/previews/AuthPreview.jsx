import React, {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import CostAccount from '../components/CostAccount.jsx';
function Preview(){const dialog=useRef(null);const [notice,setNotice]=useState('');useEffect(()=>{dialog.current.showModal()},[]);return <dialog ref={dialog} className="auth-dialog" aria-label="로그인·회원가입"><header><div className="auth-dialog-brand"><img src="/assets/story/wordmark.svg" width="76" height="24" alt="5PUS"/></div><button type="button" aria-label="로그인 화면 닫기" onClick={()=>{location.href='/#price-history'}}>×</button></header><CostAccount variant="dialog" session={{status:'signed-out',signupAvailable:true,notice,error:'',login:async()=>{setNotice('확인용 화면입니다. 실제 로그인 요청은 전송하지 않습니다.');return false},signup:async()=>{setNotice('확인용 화면입니다. 실제 가입 요청은 전송하지 않습니다.');return false}}}/></dialog>}
createRoot(document.getElementById('root')).render(<Preview/>);
