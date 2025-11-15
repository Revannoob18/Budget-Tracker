(() => {
	const form = document.getElementById('transaction-form');
	const desc = document.getElementById('desc');
	const amount = document.getElementById('amount');
	const type = document.getElementById('type');
	const categoryEl = document.getElementById('category');
	const list = document.getElementById('list');
	const balanceEl = document.getElementById('balance');
	const incomeEl = document.getElementById('income');
	const expenseEl = document.getElementById('expense');
	const yearEl = document.getElementById('year');
	const clearAllBtn = document.getElementById('clear-all');
	const exportBtn = document.getElementById('export-csv');
	const importBtn = document.getElementById('import-csv');
	const importFile = document.getElementById('import-file');
	const submitBtn = document.getElementById('submit-btn');
	const cancelEditBtn = document.getElementById('cancel-edit');

	const chartCanvas = document.getElementById('chart');
	const categorySummaryEl = document.getElementById('category-summary');
	const filterToggle = document.getElementById('filter-toggle');
	const filtersEl = document.querySelector('.filters');
	// status message element for chart
	let chartMsg = null;
	if(chartCanvas){
		const wrap = chartCanvas.parentNode || document.body;
		chartMsg = document.createElement('div');
		chartMsg.id = 'chart-msg';
		chartMsg.style.fontSize = '13px';
		chartMsg.style.color = 'var(--muted)';
		chartMsg.style.marginTop = '8px';
		wrap.appendChild(chartMsg);
	}

	yearEl.textContent = new Date().getFullYear();

	let transactions = JSON.parse(localStorage.getItem('txs') || '[]');
	let currentFilter = 'all';
	let editingId = null;
	let chart = null;

	function save() { localStorage.setItem('txs', JSON.stringify(transactions)); }

	function formatCurrency(n) {
		const abs = Math.abs(n);
		return 'Rp ' + abs.toLocaleString('id-ID');
	}

	function updateSummary() {
		const amounts = transactions.map(t => t.amount);
		const income = amounts.filter(a=>a>0).reduce((s,a)=>s+a,0);
		const expense = amounts.filter(a=>a<0).reduce((s,a)=>s+a,0);
		const balance = income + expense;
		balanceEl.textContent = formatCurrency(balance);
		incomeEl.textContent = formatCurrency(income);
		expenseEl.textContent = formatCurrency(Math.abs(expense));
	}

	function removeTransaction(id){
		transactions = transactions.filter(t=>t.id !== id);
		save();
		render();
	}

	function startEdit(tx){
		editingId = tx.id;
		desc.value = tx.desc;
		amount.value = tx.amount;
		type.value = tx.amount>0 ? 'income' : 'expense';
		categoryEl.value = tx.category || 'Lainnya';
		submitBtn.textContent = 'Simpan';
		cancelEditBtn.style.display = 'inline-block';
	}

	function cancelEdit(){
		editingId = null;
		form.reset();
		submitBtn.textContent = 'Tambah';
		cancelEditBtn.style.display = 'none';
	}

	function createTxElement(t){
		const li = document.createElement('li');
		li.className = 'tx';

		const left = document.createElement('div'); left.className='left';
		const chip = document.createElement('div'); chip.className='chip'; chip.textContent = t.category || 'Lainnya';
		const meta = document.createElement('div');
		const d = document.createElement('div'); d.className='desc'; d.textContent = t.desc;
		const note = document.createElement('div'); note.className='note'; note.textContent = new Date(t.id).toLocaleString();
		meta.appendChild(d); meta.appendChild(note);
		left.appendChild(chip); left.appendChild(meta);

		const amt = document.createElement('div'); amt.className='amount ' + (t.amount>0 ? 'plus' : 'minus'); amt.textContent = formatCurrency(t.amount);

		const actions = document.createElement('div'); actions.className='actions';
		const edit = document.createElement('button'); edit.className='btn outline'; edit.textContent='Edit';
		edit.addEventListener('click', ()=> startEdit(t));
		const del = document.createElement('button'); del.className='btn outline'; del.textContent='Hapus';
		del.addEventListener('click', ()=> removeTransaction(t.id));
		actions.appendChild(edit);
		actions.appendChild(del);

		li.appendChild(left);
		li.appendChild(amt);
		li.appendChild(actions);
		return li;
	}

	function buildCategorySummary(){
		const sums = {};
		transactions.forEach(t => {
			const cat = t.category || 'Lainnya';
			sums[cat] = (sums[cat] || 0) + t.amount;
		});
		categorySummaryEl.innerHTML = '';
		Object.keys(sums).forEach(cat => {
			const div = document.createElement('div'); div.className='cat';
			div.innerHTML = `<strong>${cat}</strong><div style="color:var(--muted);">${formatCurrency(sums[cat])}</div>`;
			categorySummaryEl.appendChild(div);
		});
	}

	function ensureChartReady(){
		return new Promise((resolve, reject) => {
			if(typeof Chart !== 'undefined') return resolve();
			// try loading fallback CDN
			const fallback = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
			const s = document.createElement('script');
			s.src = fallback;
			s.async = true;
			s.onload = () => { console.info('Chart.js loaded from fallback CDN'); resolve(); };
			s.onerror = () => { console.warn('Failed to load Chart.js fallback'); reject(new Error('Chart.js load failed')); };
			document.head.appendChild(s);
		});
	}

	function buildChart(){
		if(!chartCanvas) return;
		if(chartMsg) chartMsg.textContent = 'Mengecek Chart.js...';
		ensureChartReady().then(()=>{
			if(chartMsg) chartMsg.textContent = '';
			const sums = {};
			transactions.forEach(t => {
				if(t.amount < 0){
					const cat = t.category || 'Lainnya';
					sums[cat] = (sums[cat] || 0) + Math.abs(t.amount);
				}
			});
			const labels = Object.keys(sums);
			const data = labels.map(l => sums[l]);
			if(labels.length === 0){
				// nothing to show
				if(chart){ chart.destroy(); chart = null; }
				if(chartMsg) chartMsg.textContent = 'Tidak ada pengeluaran untuk ditampilkan.';
				return;
			}
			if(!chart){
				chart = new Chart(chartCanvas.getContext('2d'), {
					type: 'doughnut',
					data: { labels, datasets: [{ data, backgroundColor: ['#4f46e5','#06b6d4','#f97316','#ef4444','#10b981'] }] },
					options: { plugins:{legend:{position:'bottom'}}, maintainAspectRatio:false }
				});
			} else {
				chart.data.labels = labels;
				chart.data.datasets[0].data = data;
				chart.update();
			}
		}).catch(err=>{
			console.warn('Chart not available:', err);
			if(chartMsg) chartMsg.textContent = 'Chart tidak dapat dimuat (CDN diblokir atau tidak tersedia).';
		});
	}

	function exportCSV(){
		const headers = ['id','desc','amount','category'];
		const rows = transactions.map(t => [t.id, `"${String(t.desc).replace(/"/g,'""')}"`, t.amount, `"${String(t.category||'Lainnya').replace(/"/g,'""')}"`].join(','));
		const csv = [headers.join(','), ...rows].join('\n');
		const blob = new Blob([csv], {type:'text/csv'});
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url; a.download = `budget-${new Date().toISOString().slice(0,10)}.csv`; a.click();
		URL.revokeObjectURL(url);
	}

	function importCSVFile(file){
		const reader = new FileReader();
		reader.onload = e => {
			const text = e.target.result;
			const lines = text.split(/\r?\n/).filter(Boolean);
			if(lines.length < 2) return alert('CSV tidak memiliki data.');
			const header = lines.shift().split(',').map(h=>h.trim().toLowerCase());
			lines.forEach(line => {
				// simple CSV parsing: split by comma but support quoted fields
				const parts = line.match(/(?:\"([^\"]*)\"|[^,]+)/g).map(s => s.replace(/^\"|\"$/g, ''));
				const obj = {};
				header.forEach((h,i)=> obj[h]=parts[i]);
				const tx = { id: Number(obj.id) || Date.now(), desc: obj.desc || 'Impor', amount: Number(obj.amount)||0, category: (obj.category||'Lainnya').replace(/\"/g,'') };
				transactions.push(tx);
			});
			save(); render();
			alert('Impor selesai.');
		};
		reader.readAsText(file);
	}

	function render(){
		list.innerHTML = '';
		const filtered = transactions.filter(t => {
			if(currentFilter === 'all') return true;
			return currentFilter === 'income' ? t.amount>0 : t.amount<0;
		});
		if(filtered.length===0){
			const empty = document.createElement('div'); empty.className='note'; empty.textContent='Belum ada transaksi.'; list.appendChild(empty);
		} else {
			filtered.slice().reverse().forEach(t => list.appendChild(createTxElement(t)));
		}
		updateSummary();
		buildCategorySummary();
		buildChart();
	}

	// Filter toggle (mobile)
	if(filterToggle && filtersEl){
		// set initial text
		filterToggle.textContent = filtersEl.classList.contains('collapsed') ? 'Tampilkan Filter' : 'Sembunyikan Filter';
		filterToggle.addEventListener('click', ()=>{
			filtersEl.classList.toggle('collapsed');
			filterToggle.textContent = filtersEl.classList.contains('collapsed') ? 'Tampilkan Filter' : 'Sembunyikan Filter';
		});
	}

	form.addEventListener('submit', e => {
		e.preventDefault();
		const d = desc.value.trim();
		let a = parseFloat(amount.value);
		const cat = categoryEl.value || 'Lainnya';
		if(!d || !amount.value || isNaN(a)) return;
		const ttype = type.value;
		if(ttype === 'income') a = Math.abs(a);
		else if(ttype === 'expense') a = -Math.abs(a);
		if(editingId){
			transactions = transactions.map(t=> t.id === editingId ? { ...t, desc: d, amount: Math.round(a), category: cat } : t);
			save();
			cancelEdit();
			render();
			return;
		}
		const tx = { id: Date.now(), desc: d, amount: Math.round(a), category: cat };
		transactions.push(tx);
		save();
		form.reset();
		render();
	});

	cancelEditBtn.addEventListener('click', cancelEdit);

	document.querySelectorAll('.filters button[data-filter]').forEach(b => {
		b.addEventListener('click', ()=>{
			document.querySelectorAll('.filters button[data-filter]').forEach(x=>x.classList.remove('active'));
			b.classList.add('active');
			currentFilter = b.getAttribute('data-filter');
			render();
		});
	});

	clearAllBtn.addEventListener('click', ()=>{
		if(!confirm('Hapus semua transaksi? Tindakan ini tidak dapat dibatalkan.')) return;
		transactions = [];
		save();
		render();
	});

	exportBtn.addEventListener('click', exportCSV);
	importBtn.addEventListener('click', ()=> importFile.click());
	importFile.addEventListener('change', e => {
		const f = e.target.files[0]; if(!f) return;
		importCSVFile(f);
		importFile.value = '';
	});

	// initialize Chart.js if available after DOM load. Chart.js is loaded via CDN in HTML.
	render();
})();

