(() => {
  function detectGameType() {
    const gt = $('#response').data('gt') || '';

    if (gt.startsWith('ImageMarkup'))   return 'imagemark';
    if (gt.startsWith('ClozeTest'))     return 'cloze';
    if ($('.MastermindBoard').length)   return 'mastermind';
    if ($('#leftLIC').length)           return 'linkup';
    if ($('.wo-sort-zone').length)      return 'wordorder';
    if ($('.spelledinput').length)      return 'spelling';
    if ($('.allowHover').length)        return 'multiplechoice';
    if ($('.charList div.letter').length) return 'hangman';
    return 'unknown';
  }

  const GAME_NAMES = {
    imagemark:      ' Image Markup (click the right spot)',
    cloze:          ' Cloze / Fill-in-the-blank',
    mastermind:     ' Mastermind / Wordle',
    linkup:         ' Link-Up (match pairs)',
    wordorder:      ' Word Order (drag & drop)',
    spelling:       ' Spelling / Type answer',
    multiplechoice: ' Multiple Choice',
    hangman:        ' Hangman / Letter pick',
    unknown:        ' Unknown game type',
  };


  function solveSpelling(show) {
    const qrow = $('.qrow:visible:first');
    qrow.find('input.spelledinput, input.cloze[type="text"]').each(function () {
      const raw =
        $(this).attr('data-correct') ||
        qrow.find('input[name="correct[]"]').val();
      const answer = b64DecodeUnicode(raw);
      if (!answer) return;
      if (show) {
        $(this).val('').css({ outline: '2px solid #f90', background: 'rgba(255,153,0,.12)' });
        showTooltip(this, answer);
      } else {
        $(this).val(answer);
        qrow.find('.checkAnswer:visible').click() || qrow.find('.checkAnswers:visible').click();
      }
    });
  }

  function solveCloze(show) {
    const qrow = $('.qrow:visible:first');
    qrow.find('input.cloze[data-correct], select.cloze[data-correct]').each(function () {
      const answer = b64DecodeUnicode($(this).attr('data-correct'));
      if (!answer) return;
      if (show) {
        $(this).css({ outline: '2px solid #f90', background: 'rgba(255,153,0,.12)' });
        showTooltip(this, answer);
      } else {
        if (this.tagName === 'SELECT') {
          $(this).find('option').filter((_, o) =>
            b64DecodeUnicode($(o).val()) === answer ||
            $(o).text().trim().toLowerCase() === answer.toLowerCase()
          ).prop('selected', true).trigger('change');
        } else {
          $(this).val(answer).trigger('keyup');
        }
      }
    });
    if (!show) qrow.find('.checkAnswers:visible').click();
  }

  function solveMultipleChoice(show) {
    const qrow = $('.qrow:visible:first');
    qrow.find('.allowHover').each(function () {
      const isCorrect = $(this).find('.choice').data('indexval') === 1;
      if (isCorrect) {
        if (show) {
          $(this).css({ outline: '3px solid #22c55e', background: 'rgba(34,197,94,.1)' });
        } else {
          $(this).click();
        }
      } else if (show) {
        $(this).css({ outline: '1px solid #ef4444', background: 'rgba(239,68,68,.05)' });
      }
    });
  }

  function solveLinkUp(show) {
    $('input[name="correctLinks[]"]').each(function () {
      const pair = b64DecodeUnicode($(this).val());
      if (!pair) return;
      const [from, to] = pair.split('+');
      if (show) {
        $(`#lc${from}, #rc${to}`).css({ outline: '2px solid #f90' });
        showTooltip(document.getElementById(`lc${from}`), `→ #rc${to}`);
      } else {
        linkup_drawLine(`lc${from}`, null, null, `rc${to}`, false);
      }
    });
    if (!show) {
      $('#checkLinks').prop('disabled', false).click();
    }
  }

  function solveWordOrder(show) {
    const qrow = $('.qrow:visible:first');
    const correct = b64DecodeUnicode(qrow.find('input[name="correctAnswers[]"]').val());
    if (!correct) return;
    if (show) {
      showPanel('Correct order:\n' + correct.split('\n').join(' → '));
    } else {
      const correctSeq = correct.split('\n');
      const $zone = qrow.find('.wo-sort-zone');
      const $all = $zone.find('.wo-piece').detach();
      const used = [];
      correctSeq.forEach(val => {
        const $piece = $all.filter(function () {
          return $(this).data('value') === val && used.indexOf(this) === -1;
        }).first();
        if ($piece.length) { used.push($piece[0]); $zone.append($piece); }
      });
      qrow.find('.checkAnswers').prop('disabled', false).click();
    }
  }

  function solveMastermind(show) {
    const answer = b64DecodeUnicode($('#correctWord').val());
    if (!answer) { showPanel('Could not find the answer — it may be server-validated only.'); return; }
    const clean = answer.replace(/ /g, '');
    if (show) {
      showPanel('The word is: ' + clean);
    } else {
      [...clean].forEach(ch => $(`#game_board button[value="${ch.toUpperCase()}"]`).first().click());
      setTimeout(() => $('#validateWordBtn').click(), 300);
    }
  }

  function solveHangman(show) {
    const answer = b64DecodeUnicode($('input[name="word[]"]').val());
    if (!answer) { showPanel('Could not extract the word.'); return; }
    if (show) {
      showPanel('The word is: ' + answer);
    } else {
      [...answer].forEach(ch =>
        $(`.charList div.letter:contains("${ch}")`).first().click()
      );
    }
  }

  function solveImageMark(show) {
    const qrow = $('.qrow:visible:first');
    const idt  = qrow.find('input[name="correctxy[]"]').val();
    if (!idt) { showPanel('Could not find correct target.'); return; }
    const $target = $(`div[id="${idt}"]`);
    if (!$target.length) { showPanel('Target element not found in DOM.'); return; }
    if (show) {
      $target.css({ outline: '3px solid #22c55e', background: 'rgba(34,197,94,.3)', transition: 'all .3s' });
      $target[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      showPanel('Correct target is highlighted in green ↑');
    } else {
      $target.click();
    }
  }

  function b64DecodeUnicode(str) {
    if (!str || str.length < 1) return null;
    try {
      return decodeURIComponent(
        Array.prototype.map.call(atob(str), c =>
          '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
        ).join('')
      ).replace(/&quot;/g, '"').replace(/&#039;/g, "'");
    } catch { return null; }
  }

  function showTooltip(el, text) {
    const tip = document.createElement('div');
    Object.assign(tip.style, {
      position: 'absolute', background: '#1e293b', color: '#f8fafc',
      padding: '4px 10px', borderRadius: '6px', fontSize: '13px',
      zIndex: 99999, pointerEvents: 'none', whiteSpace: 'nowrap',
      boxShadow: '0 2px 8px rgba(0,0,0,.3)'
    });
    tip.textContent = '✓ ' + text;
    document.body.appendChild(tip);
    const r = el.getBoundingClientRect();
    tip.style.top  = (window.scrollY + r.bottom + 6) + 'px';
    tip.style.left = (window.scrollX + r.left) + 'px';
    setTimeout(() => tip.remove(), 5000);
  }

  function showPanel(msg) {
    let panel = document.getElementById('__solver_panel__');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = '__solver_panel__';
      Object.assign(panel.style, {
        position: 'fixed', bottom: '80px', right: '20px',
        background: '#1e293b', color: '#f1f5f9', borderRadius: '10px',
        padding: '14px 18px', fontSize: '14px', zIndex: 99999,
        maxWidth: '340px', lineHeight: '1.6', whiteSpace: 'pre-wrap',
        boxShadow: '0 4px 20px rgba(0,0,0,.4)'
      });
      document.body.appendChild(panel);
    }
    panel.textContent = msg;
    setTimeout(() => panel.remove(), 8000);
  }
  function removeUI() {
    document.getElementById('__solver_ui__')?.remove();
    document.getElementById('__solver_panel__')?.remove();
  }

  function buildUI() {
    removeUI();

    const gameType = detectGameType();
    const gameName = GAME_NAMES[gameType];

    const ui = document.createElement('div');
    ui.id = '__solver_ui__';
    Object.assign(ui.style, {
      position: 'fixed', bottom: '20px', right: '20px',
      background: '#0f172a', color: '#f1f5f9', borderRadius: '14px',
      padding: '16px 20px', zIndex: 99999, width: '300px',
      fontFamily: 'system-ui, sans-serif', fontSize: '14px',
      boxShadow: '0 8px 32px rgba(0,0,0,.5)', lineHeight: '1.5'
    });

    ui.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <span style="font-weight:600;font-size:15px">ElevBot</span>
        <button id="__solver_close__" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:18px;padding:0;line-height:1">✕</button>
      </div>
      <div style="background:#1e293b;border-radius:8px;padding:10px 12px;margin-bottom:14px;font-size:13px;color:#94a3b8">
        Detected: <span style="color:#f8fafc;font-weight:500">${gameName}</span>
      </div>
      ${gameType === 'unknown' ? `
        <div style="color:#f87171;font-size:13px;margin-bottom:10px">Could not detect game type automatically. Try refreshing or starting a question.</div>
      ` : `
        <p style="color:#94a3b8;font-size:13px;margin-bottom:14px">What do you want to do?</p>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button id="__solver_show__" style="background:#1e40af;color:#fff;border:none;border-radius:8px;padding:10px 14px;cursor:pointer;font-size:14px;font-weight:500;text-align:left">
            Show me the answer
          </button>
          <button id="__solver_do__" style="background:#166534;color:#fff;border:none;border-radius:8px;padding:10px 14px;cursor:pointer;font-size:14px;font-weight:500;text-align:left">
            Do it for me
          </button>
        </div>
      `}
      <button id="__solver_next__" style="margin-top:12px;background:#374151;color:#d1d5db;border:none;border-radius:8px;padding:8px 14px;cursor:pointer;font-size:13px;width:100%">
        Next question (auto-advance)
      </button>
    `;

    document.body.appendChild(ui);

    document.getElementById('__solver_close__').onclick = removeUI;

    if (gameType !== 'unknown') {
      document.getElementById('__solver_show__').onclick = () => dispatch(gameType, true);
      document.getElementById('__solver_do__').onclick   = () => dispatch(gameType, false);
    }

    document.getElementById('__solver_next__').onclick = () => {
      $('#nextbutton').prop('disabled', false).click();
      setTimeout(buildUI, 600);
    };
  }

  function dispatch(type, showOnly) {
    switch (type) {
      case 'spelling':       solveSpelling(showOnly);      break;
      case 'cloze':          solveCloze(showOnly);         break;
      case 'multiplechoice': solveMultipleChoice(showOnly);break;
      case 'linkup':         solveLinkUp(showOnly);        break;
      case 'wordorder':      solveWordOrder(showOnly);     break;
      case 'mastermind':     solveMastermind(showOnly);    break;
      case 'hangman':        solveHangman(showOnly);       break;
      case 'imagemark':      solveImageMark(showOnly);     break;
    }
    if (!showOnly) setTimeout(buildUI, 800);
  }

  buildUI();
})();
