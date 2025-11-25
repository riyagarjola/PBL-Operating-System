import { getProcesses } from './helpers.js';

class CPUUsageSimulator {
    constructor() {
        this.currentTime = 0;
        this.utilHistory = [];
        this.interval = null;
        this.enableAlert = true;
        this.enableAutokill = true;
        this.log_text = document.getElementById('log-text');
        this.usageCanvas = document.getElementById('usage-canvas').getContext('2d');
        this.pieCanvas = document.getElementById('util-pie-canvas').getContext('2d');
        this.processList = document.getElementById('process-list');
        this.processCount = document.getElementById('process-count') || document.createElement('p'); // Fallback if element doesn't exist
        this.processCount.id = 'process-count';
        this.processCount.textContent = 'Processes: 0';
        this.processList.parentNode.insertBefore(this.processCount, this.processList);
        this.init_events();
        this.update_process_list();
        this.update_pie_chart(0); // Initial empty pie
    }

    init_events() {
        document.getElementById('enable-alert').addEventListener('change', (e) => this.enableAlert = e.target.checked);
        document.getElementById('enable-autokill').addEventListener('change', (e) => this.enableAutokill = e.target.checked);
        document.getElementById('start-simulation').addEventListener('click', () => this.start_simulation());
        document.getElementById('stop-simulation').addEventListener('click', () => this.stop_simulation());
    }

    start_simulation() {
        if (this.interval) return;
        this.interval = setInterval(() => this.tick(), 1000);
        this.log('Usage simulation started. Utilization based on active processes (burst time simulation). Run for a while to see graph, pie, process list, alerts if >80%, log kill if >90%.');
    }

    stop_simulation() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            this.log('Usage simulation stopped.');
        }
    }

    tick() {
        const processes = getProcesses().filter(p => p.status === 'ready' || p.status === 'running');
        // Simulate utilization: base on total remaining burst time of active processes (0-100%)
        const totalBurst = processes.reduce((sum, p) => sum + (p.remainingBurst || p.burstTime), 0);
        const maxPossibleBurst = 100; // Arbitrary max for scaling to 100%
        let util = totalBurst > 0 ? Math.min((totalBurst / maxPossibleBurst) * 100, 100) : Math.random() * 50; // Fallback to random if no processes
        if (processes.length === 0) util = Math.random() * 100; // Random if no processes
        this.utilHistory.push(util);
        if (this.utilHistory.length > 60) this.utilHistory.shift(); // last 60 seconds
        const avgUtil = this.utilHistory.reduce((a, b) => a + b, 0) / this.utilHistory.length;
        document.getElementById('current-utilization').textContent = `Current Utilization: ${avgUtil.toFixed(2)}%`;

        if (this.enableAlert && avgUtil > 80 && Notification.permission === 'granted') {
            new Notification('High CPU Utilization', { body: `CPU utilization is ${avgUtil.toFixed(2)}% > 80%` });
        }

        if (this.enableAutokill && avgUtil > 90) {
            // Simulate killing a low priority process
            const lowPriProcess = processes.sort((a, b) => b.priority - a.priority)[0]; // Highest number = lowest priority
            if (lowPriProcess) {
                lowPriProcess.status = 'killed';
                this.log(`System overload >90%, killed low priority process ${lowPriProcess.name} (PID ${lowPriProcess.pid}).`);
            } else {
                this.log('System overload >90%, killing low priority tasks.');
            }
        }

        this.update_usage_view();
        this.update_pie_chart(avgUtil);
        this.update_process_list();
        this.currentTime++;
    }

    update_pie_chart(util) {
        const idle = 100 - util;
        this.pieCanvas.clearRect(0, 0, 200, 200);
        const centerX = 100;
        const centerY = 100;
        const radius = 80;
        let startAngle = 0;

        // Utilized slice (green)
        let angle = (util / 100) * 2 * Math.PI;
        this.pieCanvas.beginPath();
        this.pieCanvas.moveTo(centerX, centerY);
        this.pieCanvas.arc(centerX, centerY, radius, startAngle, startAngle + angle);
        this.pieCanvas.fillStyle = 'lightgreen';
        this.pieCanvas.fill();
        this.pieCanvas.fillStyle = 'black';
        this.pieCanvas.textAlign = 'center';
        this.pieCanvas.fillText(`${util.toFixed(1)}% Util`, centerX + Math.cos(startAngle + angle/2) * (radius / 2), centerY + Math.sin(startAngle + angle/2) * (radius / 2));
        startAngle += angle;

        // Idle slice (lightgray)
        angle = (idle / 100) * 2 * Math.PI;
        this.pieCanvas.beginPath();
        this.pieCanvas.moveTo(centerX, centerY);
        this.pieCanvas.arc(centerX, centerY, radius, startAngle, startAngle + angle);
        this.pieCanvas.fillStyle = 'lightgray';
        this.pieCanvas.fill();
        this.pieCanvas.fillStyle = 'black';
        this.pieCanvas.fillText(`${idle.toFixed(1)}% Idle`, centerX + Math.cos(startAngle + angle/2) * (radius / 2), centerY + Math.sin(startAngle + angle/2) * (radius / 2));
    }

    update_process_list() {
        const processes = getProcesses();
        const count = processes.length;
        this.processCount.textContent = `Processes in System: ${count}`;
        this.processList.innerHTML = '';
        processes.forEach(p => {
            const li = document.createElement('li');
            li.textContent = `${p.name} (PID ${p.pid}) - Status: ${p.status} | Burst: ${p.burstTime || 0} | Priority: ${p.priority || 0} | Memory: ${p.memorySize || 0}Kb | Arrival: ${p.arrivalTime || 0}`;
            this.processList.appendChild(li);
        });
        if (processes.length === 0) {
            const li = document.createElement('li');
            li.textContent = 'No processes loaded.';
            this.processList.appendChild(li);
        }
    }

    update_usage_view() {
        this.usageCanvas.clearRect(0, 0, 600, 300);
        this.usageCanvas.beginPath();
        this.usageCanvas.moveTo(0, 300);
        const scaleX = 600 / (this.utilHistory.length - 1 || 1);
        const scaleY = 300 / 100;
        for (let i = 0; i < this.utilHistory.length; i++) {
            this.usageCanvas.lineTo(i * scaleX, 300 - this.utilHistory[i] * scaleY);
        }
        this.usageCanvas.strokeStyle = 'blue';
        this.usageCanvas.stroke();
        // labels
        this.usageCanvas.fillStyle = 'black';
        for (let t = 0; t <= this.currentTime; t += 10) {
            if (t < this.utilHistory.length) this.usageCanvas.fillText(t, t * scaleX, 310);
        }
        for (let u = 0; u <= 100; u += 20) {
            this.usageCanvas.fillText(u + '%', 610, 300 - u * scaleY);
        }
    }

    log(message) {
        this.log_text.value += `${message}\n`;
        this.log_text.scrollTop = this.log_text.scrollHeight;
    }
}

const simulator = new CPUUsageSimulator();