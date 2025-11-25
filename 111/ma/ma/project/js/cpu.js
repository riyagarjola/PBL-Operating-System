import { getProcesses, addProcess, updateProcess } from './helpers.js';

class CPUSimulator {
    constructor() {
        this.algorithm = 'FCFS';
        this.quantum = 2;
        this.log_text = document.getElementById('log-text');
        this.ganttCanvas = document.getElementById('gantt-canvas').getContext('2d');
        this.ganttText = document.getElementById('gantt-text');
        this.init_events();
    }

    init_events() {
        document.getElementById('algorithm-select').addEventListener('change', (e) => this.algorithm = e.target.value);
        document.getElementById('quantum-var').addEventListener('input', (e) => this.quantum = parseInt(e.target.value) || 2);
        document.getElementById('demo-button').addEventListener('click', () => this.demo_data());
        document.getElementById('start-simulation').addEventListener('click', () => this.run_scheduling());
        document.getElementById('enable-notifications').addEventListener('click', () => this.enable_notifications());
    }

    enable_notifications() {
        if (!("Notification" in window)) {
            alert("This browser does not support desktop notification");
        } else if (Notification.permission !== "granted") {
            Notification.requestPermission();
        }
    }

    demo_data() {
        localStorage.clear();
        const demoProcesses = [
            {name: 'P1', memorySize: 0, burstTime: 24, priority: 3, arrivalTime: 0, offset: 0, partitionIndex: -1, status: 'ready'},
            {name: 'P2', memorySize: 0, burstTime: 3, priority: 1, arrivalTime: 0, offset: 0, partitionIndex: -1, status: 'ready'},
            {name: 'P3', memorySize: 0, burstTime: 3, priority: 4, arrivalTime: 0, offset: 0, partitionIndex: -1, status: 'ready'},
            {name: 'P4', memorySize: 0, burstTime: 6, priority: 2, arrivalTime: 0, offset: 0, partitionIndex: -1, status: 'ready'}
        ];
        demoProcesses.forEach(p => addProcess(p));
        this.log('Demo data loaded for CPU Scheduling.');
        this.update_table();
    }

    run_scheduling() {
        let processes = getProcesses().filter(p => p.status === 'ready' || p.status === 'new');
        if (processes.length === 0) {
            alert('No processes to schedule.');
            return;
        }
        processes.forEach(p => {
            p.remaining = p.burstTime;
            p.completion = 0;
            p.turnaround = 0;
            p.waiting = 0;
            p.response = -1;
            updateProcess(p);
        });
        let gantt = [];
        let currentTime = 0;
        let completed = 0;
        let readyQueue = [];
        let idleTime = 0;

        processes.sort((a, b) => a.arrivalTime - b.arrivalTime);

        if (this.algorithm === 'FCFS') {
            let i = 0;
            while (completed < processes.length) {
                if (i < processes.length && processes[i].arrivalTime <= currentTime) {
                    let p = processes[i];
                    i++;
                    if (currentTime < p.arrivalTime) currentTime = p.arrivalTime;
                    if (p.response < 0) p.response = currentTime - p.arrivalTime;
                    p.waiting = currentTime - p.arrivalTime;
                    let start = currentTime;
                    currentTime += p.burstTime;
                    p.completion = currentTime;
                    p.turnaround = p.completion - p.arrivalTime;
                    p.status = 'terminated';
                    updateProcess(p);
                    gantt.push({pid: p.pid, start, end: currentTime});
                    completed++;
                } else {
                    currentTime++;
                    idleTime++;
                }
            }
        } else if (this.algorithm === 'SJF') {
            let available = [];
            while (completed < processes.length) {
                available = processes.filter(p => p.arrivalTime <= currentTime && p.remaining > 0);
                if (available.length === 0) {
                    currentTime++;
                    idleTime++;
                    continue;
                }
                available.sort((a, b) => a.burstTime - b.burstTime);
                let p = available[0];
                if (p.response < 0) p.response = currentTime - p.arrivalTime;
                p.waiting = currentTime - p.arrivalTime;
                let start = currentTime;
                currentTime += p.remaining;
                p.remaining = 0;
                p.completion = currentTime;
                p.turnaround = p.completion - p.arrivalTime;
                p.status = 'terminated';
                updateProcess(p);
                gantt.push({pid: p.pid, start, end: currentTime});
                completed++;
            }
        } else if (this.algorithm === 'Priority') {
            let available = [];
            while (completed < processes.length) {
                available = processes.filter(p => p.arrivalTime <= currentTime && p.remaining > 0);
                if (available.length === 0) {
                    currentTime++;
                    idleTime++;
                    continue;
                }
                available.sort((a, b) => a.priority - b.priority); // lower number higher priority
                let p = available[0];
                if (p.response < 0) p.response = currentTime - p.arrivalTime;
                p.waiting = currentTime - p.arrivalTime;
                let start = currentTime;
                currentTime += p.remaining;
                p.remaining = 0;
                p.completion = currentTime;
                p.turnaround = p.completion - p.arrivalTime;
                p.status = 'terminated';
                updateProcess(p);
                gantt.push({pid: p.pid, start, end: currentTime});
                completed++;
            }
        } else if (this.algorithm === 'Round Robin') {
            let queue = [];
            let i = 0;
            while (true) {
                while (i < processes.length && processes[i].arrivalTime <= currentTime) {
                    queue.push(processes[i]);
                    i++;
                }
                if (queue.length === 0) {
                    if (i < processes.length) {
                        currentTime = processes[i].arrivalTime;
                    } else {
                        break;
                    }
                    idleTime++;
                    continue;
                }
                let p = queue.shift();
                if (p.remaining > 0) {
                    if (p.response < 0) p.response = currentTime - p.arrivalTime;
                    let slice = Math.min(this.quantum, p.remaining);
                    gantt.push({pid: p.pid, start: currentTime, end: currentTime + slice});
                    currentTime += slice;
                    p.remaining -= slice;
                    let nextArrivals = processes.filter(pr => pr.arrivalTime > gantt[gantt.length-1].start && pr.arrivalTime <= currentTime);
                    nextArrivals.forEach(pr => queue.push(pr));
                    if (p.remaining > 0) {
                        queue.push(p);
                    } else {
                        p.completion = currentTime;
                        p.turnaround = p.completion - p.arrivalTime;
                        p.waiting = p.turnaround - p.burstTime;
                        p.status = 'terminated';
                        updateProcess(p);
                        completed++;
                    }
                }
                if (completed === processes.length) break;
            }
        }

        this.update_gantt_view(gantt);
        this.update_gantt_text(gantt);
        this.update_table();
        this.calculate_metrics(processes, currentTime, idleTime);
        this.log(`Scheduling completed using ${this.algorithm}.`);
    }

    update_gantt_view(gantt) {
        this.ganttCanvas.clearRect(0, 0, 600, 100);
        const maxTime = gantt.length > 0 ? gantt[gantt.length - 1].end : 1;
        const scale = 600 / maxTime;
        gantt.forEach((entry) => {
            const width = (entry.end - entry.start) * scale;
            const x = entry.start * scale;
            this.ganttCanvas.fillStyle = 'lightgreen';
            this.ganttCanvas.fillRect(x, 20, width, 60);
            this.ganttCanvas.strokeRect(x, 20, width, 60);
            this.ganttCanvas.fillStyle = 'black';
            this.ganttCanvas.fillText(`P${entry.pid}`, x + width / 2, 50);
        });
        for (let t = 0; t <= maxTime; t += 5) {
            this.ganttCanvas.fillText(t, t * scale, 90);
        }
    }

    update_gantt_text(gantt) {
        this.ganttText.textContent = gantt.map(entry => `[${entry.start}-${entry.end}: P${entry.pid}]`).join(' ');
    }

    update_table() {
        const tbody = document.querySelector('#cpu-table tbody');
        tbody.innerHTML = '';
        getProcesses().forEach(p => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${p.name}</td>
                <td>${p.pid}</td>
                <td>${p.arrivalTime}</td>
                <td>${p.burstTime}</td>
                <td>${p.priority}</td>
                <td>${p.completion || ''}</td>
                <td>${p.turnaround || ''}</td>
                <td>${p.waiting || ''}</td>
                <td>${p.response >= 0 ? p.response : ''}</td>
            `;
            tbody.appendChild(row);
        });
    }

    calculate_metrics(processes, totalTime, idleTime) {
        const avgTAT = processes.reduce((sum, p) => sum + p.turnaround, 0) / processes.length;
        const avgWT = processes.reduce((sum, p) => sum + p.waiting, 0) / processes.length;
        const avgRT = processes.reduce((sum, p) => sum + p.response, 0) / processes.length;
        const throughput = processes.length / totalTime;
        const utilization = ((totalTime - idleTime) / totalTime * 100).toFixed(2);
        document.getElementById('averages').textContent = `Avg TAT: ${avgTAT.toFixed(2)} | Avg WT: ${avgWT.toFixed(2)} | Avg RT: ${avgRT.toFixed(2)}`;
        document.getElementById('throughput').textContent = `Throughput: ${throughput.toFixed(2)}`;
        document.getElementById('utilization').textContent = `CPU Utilization: ${utilization}%`;
    }

    log(message) {
        this.log_text.value += `${message}\n`;
        this.log_text.scrollTop = this.log_text.scrollHeight;
    }
}

const simulator = new CPUSimulator();